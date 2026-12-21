"""HTTPS/WSS checks for the approved family site. No credentials in logs."""
import json
from pathlib import Path
from datetime import datetime, timezone
import sys
import httpx
from websockets.sync.client import connect

origin = 'https://wonder-kart-family-r1.stripedoasis.chatgpt.site'
password = sys.stdin.readline().strip()
assert len(password) >= 12
print(datetime.now(timezone.utc).isoformat(), origin)
with httpx.Client(base_url=origin, timeout=15) as http:
    first = http.get('/')
    print('anonymous',first.status_code,'gate', '家庭测试口令' in first.text)
    assert first.status_code == 200 and '家庭测试口令' in first.text
    assert http.get('/app.js').status_code == 403
    for candidate, status in [('wrong-pass-1234',403), (password,303)]:
        result = http.post('/enter', data={'pass': candidate}, headers={'Origin': origin})
        print('POST', result.status_code, 'expected',status)
        assert result.status_code == status
    cookie = http.cookies.get('__Host-wk')
    assert cookie
    for name in ['index.html','app.js','style.css','NOTICES.txt']:
        data = http.get('/' if name=='index.html' else '/'+name)
        same = data.content == Path('dist',name).read_bytes()
        print(name, data.status_code, len(data.content), 'matches build', same)
        assert same
    print('PASS anonymous login flow, credential check and exact static files')

def sock():
    return connect('wss://'+origin.split('//')[1]+'/room', origin=origin,
                   additional_headers={'Cookie':'__Host-wk='+cookie}, open_timeout=10, close_timeout=3)

def send(client, **data):
    client.send(json.dumps(data))

def read(client, kind, wait=6):
    data = json.loads(client.recv(timeout=wait))
    assert data['type'] == kind
    return data

def soak(pair):
    import math
    from time import monotonic
    from threading import Thread
    results = []
    hz = 10 if '--drive' in sys.argv else 2
    target = 301 * hz
    def run(label, client):
        times, replies, peer = {}, {}, []
        start = monotonic()
        n, states, sent = 0, 0, 0
        while monotonic()-start < 305:
            elapsed = monotonic() - start
            if elapsed >= n/2 and n < 602:
                times[n] = monotonic()
                send(client,type='ping',seq=n)
                n += 1
            if elapsed >= sent/hz and sent < target:
                send(client,type='state',x=1,z=-(sent%180),yaw=0,speed=1)
                sent += 1
            if n == 602 and len(replies) == n and len(peer) == n and sent == states == target:
                break
            try:
                item = json.loads(client.recv(timeout=.05))
            except TimeoutError:
                continue
            if item['type']=='ping':
                peer.append(item['seq'])
                send(client,type='pong',seq=item['seq'])
            if item['type']=='state':
                states+=1
            if item['type']=='pong':
                seq = item['seq']
                replies[seq] = (monotonic() - times[seq])*1000
        duration = monotonic()-start
        samples = sorted(t for t in replies.values() if t<3000)
        q = lambda f: round(samples[math.ceil(f*len(samples))-1],2) if samples else None
        results.append(dict(direction=label,seconds=round(duration,2),sent=n,reply=len(replies),
            within3s=len(samples),p50=q(.5),p95=q(.95),peerPings=len(peer),sentStates=sent,peerStates=states,
            ordered=peer==list(range(n)) and list(replies)==list(range(n))))
    threads = [Thread(target=run,args=(k,c)) for k,c in zip(['ABA','BAB'],pair)]
    print('public WSS soak started, two cloud clients, 2 Hz independent probes,',hz,'Hz simulated states')
    for t in threads: t.start()
    for t in threads: t.join()
    print(datetime.now(timezone.utc).isoformat(),results)
    assert len(results)==2 and all(r['seconds']>=300 and r['sent']==602 and r['sentStates']==target for r in results)
    print('>=99% within 3 s in both directions:', all(r['within3s']/r['sent'] >= .99 for r in results))
    print('P95 <=150 ms in both directions:', all(r['p95'] is not None and r['p95'] <= 150 for r in results))
    print('All probes in order and state counts match:', all(r['ordered'] and r['peerStates']==target for r in results))

def reconnect(a,b,code,previous):
    from time import monotonic,sleep
    start = monotonic()
    b.close()
    print('client B transport closed after',round(monotonic()-start,2),'s')
    members = read(a,'members',wait=14)['members']
    print('offline roster received after',round(monotonic()-start,2),'s')
    assert len(members) == 2 and sum(bool(m['online']) for m in members) == 1
    send(a,type='state',x=7,z=-1,yaw=0,speed=1)
    sleep(1.2)
    with sock() as new:
        send(new,type='resume',code=code,token=previous)
        current = read(new,'joined')
        assert current['code'] == code and current['token'] != previous
        for client in (new,a):
            assert sum(bool(m['online']) for m in read(client,'members')['members']) == 2
        print('PASS offline roster, rejoin and credential rotation in', round(monotonic()-start,2),
              's including 1.2 s deliberate delay')
        send(a, type='state',x=8,z=-2,yaw=0,speed=2)
        assert read(new,'state')['x'] == 8
        send(new,type='ping',seq=200)
        assert read(a,'ping')['seq']==200
        send(a,type='pong',seq=200)
        assert read(new,'pong')['seq']==200
        send(new,type='leave')
        assert len(read(a,'members')['members']) == 1
        print('PASS new state, round trip and explicit seat removal after resume')

try:
    with sock() as a:
        print('upgrade 101')
        send(a, type='create', name='A', **{'pass':password})
        code = read(a,'joined')['code']
        read(a,'members')
        send(a,type='echo',seq=1)
        assert read(a,'echo')['seq']==1
        print('PASS single-client WSS')
        with sock() as b:
            send(b,type='join',code=code,name='B', **{'pass':password})
            joined = read(b,'joined')
            for client in (a,b):
                assert len(read(client,'members')['members'])==2
            for n,(sender,receiver) in enumerate([(a,b),(b,a)]):
                send(sender,type='ping',seq=n)
                assert read(receiver,'ping')['seq']==n
                send(receiver,type='pong',seq=n)
                assert read(sender,'pong')['seq']==n
            print('PASS two connections from one cloud host')
            if '--soak' in sys.argv:
                soak([a,b])
            if '--resume' in sys.argv:
                reconnect(a,b,code,joined['token'])
            else:
                send(b,type='leave')
            send(a,type='leave')
except Exception as error:
    print('WSS not verified:',type(error).__name__, 'line',error.__traceback__.tb_next.tb_lineno if error.__traceback__.tb_next else error.__traceback__.tb_lineno, getattr(error,'code',None), getattr(error,'reason','') if getattr(error,'code',0)==1008 else '', getattr(getattr(error,'response',None),'status_code',None))
    sys.exit(1)
