import test from 'node:test'
import assert from 'node:assert/strict'
import {courses,series} from './courses.mjs'

test('desert series independently selects Desert Loop; legacy series unchanged',()=>{
  assert.equal(series[courses.canyon.series].music,'desert')
  for (const id of ['grass','ranch']) assert.equal(series[courses[id].series].music,'race')
  for (const id of ['bay','harbor']) assert.equal(series[courses[id].series].music,'coast')
})
