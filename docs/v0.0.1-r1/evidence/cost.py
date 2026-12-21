"""Planning estimates only. Run from docs/v0.0.1-r1 with Python 3, no network."""
import json


def size(**fields):
    return len(json.dumps(fields, separators=(',', ':')).encode())


# Illustrative messages in the current lab/net/core.mjs format, not packet captures.
state = size(type="state", x=-2.015832134519865, z=-127.61238274521555,
             yaw=0.03651209876123456, speed=20.294512345678912)
probe = size(type="pong", seq=123456)
assert state <= 128 and probe <= 40
print(f'示例 JSON（字节） state={state} pong={probe}')
print('|人数|月房时|实时 Mbit/s|实时 GB|静态 GB|月合计 GB|无卡 Render 免费档|Render 常驻 USD|香港算例 USD|杭州算例 CNY|')
print('|---:|---:|---:|---:|---:|---:|---|---:|---:|---:|')
for n in (2, 3, 4, 8):
    # Upper budget, pairwise state + 2 ping and 2 pong per peer per second.
    bps = n * ((n - 1) * (10 * (128 + 100) + 4 * (40 + 100)) + 0.5 * (40 + 100)) * 1.15
    for h in (10, 30, 100):
        realtime = bps * 3600 * h / 1e9
        static = n * h * 1e6 / 1e9
        total = realtime + static
        free = '$0' if total <= 5 else '超出 5 GB'
        paid = 7 + max(0, total - 5) * 0.15
        # Assumed quota 100 GB, domain renewal budgets USD 15 / CNY 90 per year.
        hk = 3.50 + 15 / 12 + max(0, total - 100) * 0.153
        cn = 34 + 90 / 12 + max(0, total - 100) * 0.8
        print(f'|{n}|{h}|{bps*8/1e6:.3f}|{realtime:.3f}|{static:.3f}|{total:.3f}|'
              f'{free}|{paid:.2f}|{hk:.2f}|{cn:.2f}|')
