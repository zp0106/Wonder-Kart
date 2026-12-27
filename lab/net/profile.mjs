// Shared by the lobby, local garage and race authority. No renderer or browser imports.
const index=(n,count)=>Number.isInteger(n) && n>=0 && n<count ? n : 0
export const outfitFor=[0,1,3,2,8,9,10,11,12,13,14,15]
export function sanitizeLook(look) {
  const character=index(look?.character,16)
  const outfit=index(look?.outfit,outfitFor.length+1)
  return {
    character, body:index(look?.body,17), color:index(look?.color,6), skin:index(look?.skin,13), ...((look?.plate!==undefined)?{plate:index(look.plate,7)}:{}),
    outfit:character===outfitFor[outfit-1] ? outfit : 0
  }
}

// Keep text and symbols, including emoji sequences. Drop controls and bidi
// overrides. A short input bound also limits runs of combining marks.
const segmenter=typeof Intl.Segmenter==='function' ? new Intl.Segmenter() : null
export function nickname(value,fallback='车手') {
  if(typeof value!=='string') return fallback
  const text=value.slice(0,160).normalize('NFC')
    .replace(/[^\p{L}\p{N}\p{M}\p{P}\p{S}\p{Zs}\u200d]/gu,'').trim()
  const units=segmenter ? Array.from(segmenter.segment(text),s=>s.segment) : [...text]
  const short=units.slice(0,10).join('').trim()
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(short) ? short : fallback
}
