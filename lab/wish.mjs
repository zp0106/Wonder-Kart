import {prices,owns} from './collection.mjs'

// A wish never writes the collection snapshot, even if storage is unavailable.
export const wishKey='wonder-kart.wish.v1'
export function wishList(storage){
  let temporary,session=!storage
  function save(value){
    temporary=value
    try {storage?.setItem(wishKey,JSON.stringify(value))}
    catch {session=true}
  }
  function read(state){
    let target=temporary
    if(!session)try{target=JSON.parse(storage.getItem(wishKey))}catch{return null}
    if(!target)return null
    const {key,i}=target
    if(!Object.hasOwn(prices,key)||!Number.isInteger(i)||!prices[key][i])return null
    if(owns(state,key,i)){save(null);return null}
    const price=prices[key][i]
    return {key,i,price,short:Math.max(0,price-state.coins)}
  }
  return {read,save,get session(){return session}}
}
