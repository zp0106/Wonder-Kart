import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nickname, sanitizeLook } from './profile.mjs'

test('room aliases preserve text, punctuation and emoji, fallback instead of blocking a seat',()=>{
  for(let c=33;c<=126;c++) {
    const name='A'+String.fromCharCode(c)+'7'
    assert.equal(nickname(name),name)
  }
  for(const text of ['我是 第1名！','🚀爸-爸_2','萌🐼·（小）！','🧑🏽‍🚀','すし，A！','🏁'.repeat(10),'👨‍👩‍👧‍👦'.repeat(10)])
    assert.equal(nickname('  '+text+' '),text)
  assert.equal(nickname('z\u202e\u0000👋🏻e\u0301'),'z👋🏻é')
  assert.equal(nickname('123456789🏎️EXTRA'),'123456789🏎️')
  for(const input of [42,{},null,'',' ','\n\r','\u200d','\u202e','\ud800']) assert.equal(nickname(input),'车手')
})

test('room appearance handles legacy saves, cross-body wraps, bound outfits and no tuning input',()=>{
  const look={character:0,body:2,color:4}
  assert.deepEqual(sanitizeLook(look),{...look,skin:0,outfit:0})
  for(const [i,character] of [0,1,3,2].entries()) for(let body=0;body<9;body++) {
    const selected={character,body,color:5,outfit:i+1,skin:i+1}
    assert.deepEqual(sanitizeLook({...selected,speed:999,grip:999}),selected)
    assert.equal(sanitizeLook({...selected,character:7}).outfit,0)
  }
  assert.deepEqual(sanitizeLook({character:14,body:15,color:6,skin:11,outfit:-1}),
    {character:0,body:0,color:0,skin:0,outfit:0})
})
