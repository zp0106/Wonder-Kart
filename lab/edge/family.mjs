// Reuse the existing database without changing the legacy two-seat room format.
// Each prefixed row contains a host and a JSON object keyed by guest seat.
// UPDATE RETURNING synchronizes all peers in one trip, with a lease guard to
// prevent old sockets from writing to a reclaimed seat. Only hashes reach DB.
export function edgeFamily(db) {
  const query=async(sql,...args)=>{
    const row=await db.prepare(sql).bind(...args).first()
    if(!row) return null
    const guests=JSON.parse(row.b)
    const seats=[JSON.parse(row.a)]
    for(let i=1;i<=7;i++) seats.push(guests['s'+i])
    return seats
  }
  return {
    async create(code,host) {
      const now=Date.now()
      await db.prepare('DELETE FROM wk_rooms WHERE touched < ?').bind(now-30000).run()
      return query("INSERT OR IGNORE INTO wk_rooms(code,a,b,touched) SELECT ?,?,'{}',? WHERE (SELECT count(*) FROM wk_rooms)<32 RETURNING a,b",
        'f:'+code,JSON.stringify(host),now)
    },
    read(code) {return query('SELECT a,b FROM wk_rooms WHERE code=?','f:'+code)},
    save(code,id,previous,seat,joining) {
      const key='f:'+code, now=Date.now()
      if(!id && !seat) return db.prepare("DELETE FROM wk_rooms WHERE code=? AND json_extract(a,'$.h')=?").bind(key,previous).run()
      if(!id) return query("UPDATE wk_rooms SET a=?,touched=? WHERE code=? AND json_extract(a,'$.h')=? RETURNING a,b",
        JSON.stringify(seat),now,key,previous)
      const path='$.s'+id
      const open=joining?" AND COALESCE(json_extract(a,'$.data.phase'),'') NOT IN ('race','results') AND json_extract(a,'$.offline') IS NOT 1 AND json_extract(a,'$.until')>?":''
      return query("UPDATE wk_rooms SET b=json_set(b,?,json(?)),touched=? WHERE code=? AND json_extract(b,?) IS ?"+open+" RETURNING a,b",
        path,JSON.stringify(seat),now,key,path+'.h',previous??null,...(joining?[now+21000]:[]))
    }
  }
}
