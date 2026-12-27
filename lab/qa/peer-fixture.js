class Events{constructor(){this.h=new Map()}on(e,f){if(!this.h.has(e))this.h.set(e,[]);this.h.get(e).push(f);return this}emit(e,...a){for(const f of this.h.get(e)||[])f(...a)}}
class C extends Events{
 constructor(peer,to,id){super();this.peer=peer;this.to=to;this.id=id;this.open=false;this.dataChannel={bufferedAmount:0}}
 send(data){if(this.open)this.peer.tx({op:'data',to:this.to,id:this.id,data})}
 close(){if(!this.open)return;this.open=false;this.peer.tx({op:'close',to:this.to,id:this.id});this.emit('close')}
}
window.Peer=class Peer extends Events{
 constructor(id){super();this.id=typeof id==='string'?id:crypto.randomUUID();this.links=new Map;this.socket=new WebSocket('ws://'+location.host+'/qa-peer');this.socket.onopen=()=>this.tx({op:'register',id:this.id});this.socket.onmessage=e=>this.receive(JSON.parse(e.data));this.socket.onclose=()=>this.emit('disconnected')}
 tx(x){if(this.socket.readyState===1)this.socket.send(JSON.stringify(x))}
 connect(to){const id=crypto.randomUUID(),c=new C(this,to,id);this.links.set(id,c);this.tx({op:'connect',to,id});return c}
 receive(m){
  if(m.op==='registered')return this.emit('open',m.id)
  if(m.op==='error')return this.emit('error',{type:m.type})
  if(m.op==='connect'){const c=new C(this,m.from,m.id);this.links.set(m.id,c);this.emit('connection',c);c.open=true;c.emit('open');this.tx({op:'ack',to:m.from,id:m.id});return}
  if(m.op==='peer-close'){for(const c of this.links.values())if(c.to===m.from&&c.open){c.open=false;c.emit('close')}return}
  const c=this.links.get(m.id);if(!c)return
  if(m.op==='ack'){c.open=true;c.emit('open')}
  if(m.op==='data'&&c.open)c.emit('data',m.data)
  if(m.op==='close'&&c.open){c.open=false;c.emit('close')}
 }
 destroy(){for(const c of this.links.values())c.close();this.socket.close()}
}
