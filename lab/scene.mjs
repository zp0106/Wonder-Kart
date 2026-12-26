import {
  Scene, Color, Fog, WebGLRenderer, PerspectiveCamera, Mesh, MeshLambertMaterial,
  MeshBasicMaterial, BoxGeometry, CylinderGeometry, SphereGeometry, PlaneGeometry,
  Group, HemisphereLight, DirectionalLight, InstancedMesh, CanvasTexture,
  SRGBColorSpace, Object3D, Vector3
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { spec } from './physics.mjs'

const navy = 0x14203b, ivory = 0xfff6de, red = 0xff391a, black = 0x151b2c
const box = new BoxGeometry(), ball = new SphereGeometry(1, 16, 10)
const tube = new CylinderGeometry(1, 1, 1, 24)
const cone = new CylinderGeometry(0.08, 1, 1, 9)
const mats = new Map()
function put(parent, geometry, color, x, y, z, w, h, d) {
  if (!mats.has(color)) mats.set(color, new MeshLambertMaterial({ color }))
  const m = new Mesh(geometry, mats.get(color))
  m.position.set(x, y, z)
  m.scale.set(w, h, d)
  parent.add(m)
  return m
}

// Build batches for the static scenery, one draw per primitive.
function landscape(scene) {
  const batches = new Map()
  const lowPoly = new SphereGeometry(1, 10, 7)
  const t = new Object3D()
  function add(shape, color, x, y, z, w, h, d, roll = 0) {
    if (!batches.has(shape)) batches.set(shape, [])
    t.position.set(x, y, z)
    t.rotation.z = roll
    t.scale.set(w, h, d)
    t.updateMatrix()
    batches.get(shape).push([t.matrix.clone(), new Color(color)])
  }
  const road = spec.halfWidth
  add(box, 0x35bfcd, 0, -1.3, -90, 480, 1, 580)
  add(box, 0x92cd4b, 0, -0.53, -100, 42, 1, 252)
  add(box, 0x515a72, 0, -0.05, -100, road * 2, 0.1, 246)
  for (let i = 0; i < 24; i++) {
    for (let j = 0; j < 3; j++) {
      add(box, (i + j) % 2 ? ivory : navy, i / 2 - 5.75, 0.008, -4 - j / 2, 0.5, 0.01, 0.5)
    }
  }
  for (const s of [-1, 1]) {
    add(box, ivory, s * 5.7, 0.006, -100, 0.14, 0.01, 244)
    for (let i = 0; i < 120; i++) {
      const z = 16 - i * 2
      add(box, i % 2 ? red : ivory, s * 6.25, 0, z, 0.54, 0.1, 2)
      if (i % 3 === 0) add(box, ivory, 2.1 * s, 0.004, z, 0.1, 0.01, 2.1)
      add(box, i % 5 < 2 ? 0x207bc7 : ivory, s * 7.9, 0.29, z, 0.6, 0.65, 1.98)
      if (i % 5 === 2) {
        const x = s * (10 + i % 7), size = 1 + (i % 4) / 3
        add(lowPoly, 0x61ac45, x + 0.65, -0.021, z, size * 1.45, 0.009, size)
        add(tube, 0x955038, x, 1, z, 0.22, 2.2, 0.22)
        for (const j of [0, 1]) {
          const r = size * (1.2 - j * 0.28)
          add(cone, j ? 0x6abb42 : 0x219155, x, 1 + size * (0.95 + j), z, r, size * 2.5, r)
        }
      }
      if (i % 8 === 3) {
        add(tube, ivory, s * 7.7, 1.95, z, 0.05, 4, 0.05)
        add(box, i % 16 === 3 ? 0xff5122 : 0x027bba, s * 8.1, 3, z, 0.85, 2.2, 0.08)
        for (const j of [-1, 0, 1]) add(box, ivory, s * 8.1, 3 + j * 0.34, z + 0.05, 0.9, 0.13, 0.04, s * 0.36)
      }
    }
    for (let i = 0; i < 12; i++) {
      const z = 8 - 24 * i, h = 6 + (i * 7 + s) % 11
      add(lowPoly, i % 2 ? 0x32ad85 : 0x48a2ad, s * (36 + i % 3 * 15), -2, z, 18, h, 19)
      add(lowPoly, 0x78b9ce, s * (72 - i % 3 * 18), -5, z - 20, 26, h * 2.1, 22)
      for (const k of [-1, 0, 1]) {
        add(lowPoly, 0xfffefa, s * (20 + i % 5 * 9) + k * 4, 12 + i % 4 * 5, z, 4.5, k ? 1.5 : 3, 3)
      }
    }
    for (const z of [-26, -113, -209]) {
      add(box, navy, s * 7, 2.65, z, 0.58, 5.3, 0.58)
      add(box, 0xffab14, s * 7, 1.1, z, 0.68, 2.2, 0.69)
    }
  }
  for (let i = 0; i < 7; i++) {
    const x = i % 2 ? 16 : -17, z = -34 - 29 * i
    add(tube, ivory, x, 4.5, z, 0.57, 9, 0.57)
    add(lowPoly, 0xffbe28, x, 9, z + 0.85, 0.69, 0.69, 0.69)
    for (let k = 0; k < 3; k++) {
      const a = k * Math.PI * 2 / 3 + 0.42 + i
      add(box, ivory, x - 2.5 * Math.sin(a), 9 + 2.5 * Math.cos(a), z + 0.62, 0.53, 5, 0.2, a)
      add(box, red, x - 4.65 * Math.sin(a), 9 + 4.65 * Math.cos(a), z + 0.62, 0.54, 0.7, 0.22, a)
    }
  }
  const panel = document.createElement('canvas')
  panel.width = 1024
  panel.height = 128
  const ctx = panel.getContext('2d')
  ctx.fillStyle = '#132646'
  ctx.fillRect(0, 0, 1024, 128)
  ctx.fillStyle = '#fff9e7'
  ctx.textAlign = 'center'
  ctx.font = 'italic 1000 92px sans-serif'
  ctx.fillText('WONDER KART', 512, 99)
  for (const offset of [0, 896]) for (let i = 0; i < 16; i++) {
    if ((i % 4 + (i >> 2)) % 2) ctx.fillRect(offset + (i % 4) * 32, (i >> 2) * 32, 32, 32)
  }
  const map = new CanvasTexture(panel)
  map.colorSpace = SRGBColorSpace
  for (const z of [-26, -113, -209]) {
    const sign = new Mesh(new PlaneGeometry(14.6, 1.82), new MeshBasicMaterial({ map }))
    sign.position.set(0, 5.5, z)
    scene.add(sign)
    add(box, 0xff9b16, 0, 4.55, z, 14.6, 0.13, 0.25)
  }
  for (const [geo, list] of batches) {
    const batch = new InstancedMesh(geo, new MeshLambertMaterial({ flatShading: true }), list.length)
    list.forEach(([matrix, color], i) => {
      batch.setMatrixAt(i, matrix)
      batch.setColorAt(i, color)
    })
    scene.add(batch)
  }
}

export function kart(scene) {
  const shell = new Group()
  scene.add(shell)
  const part = (color, x, y, z, w, h, d, radius = 0.05) =>
    put(shell, new RoundedBoxGeometry(w, h, d, 2, radius), color, x, y, z, 1, 1, 1)
  const wheels = []
  part(navy, 0, -0.22, 0, 1.37, 0.22, 2.63)
  part(red, 0, -0.01, 0, 1.42, 0.46, 2.52, 0.18)
  part(red, 0, 0.14, -0.83, 1.26, 0.39, 1.04, 0.16)
  part(black, 0, 0.34, 0.29, 0.86, 0.91, 0.42, 0.16).rotation.x = 0.2
  part(navy, 0, 0.72, 0.16, 0.64, 0.28, 0.46, 0.12)
  // Unoccupied crash-test helmet on the rig
  put(shell, ball, 0xffb400, 0, 0.97, 0.04, 0.49, 0.47, 0.49)
  put(shell, ball, ivory, 0, 0.98, 0.04, 0.14, 0.47, 0.50)
  put(shell, ball, 0x163550, 0, 1, -0.22, 0.48, 0.25, 0.39)
  part(black, 0, -0.1, 1.32, 1.88, 0.26, 0.24)
  part(0xffac14, 0, -0.06, 1.452, 0.55, 0.195, 0.04)
  for (const s of [-1, 1]) {
    part(red, s * 0.87, -0.06, 0, 0.44, 0.43, 0.95, 0.13)
    part(ivory, s * 0.86, 0.154, 0, 0.105, 0.02, 0.67)
    part(navy, s * 0.58, 0.32, 1.07, 0.1, 0.64, 0.15).rotation.x = 0.25
    part(red, s * 1.02, 0.62, 1.18, 0.1, 0.32, 0.52)
    part(0xff2611, s * 0.63, -0.044, 1.454, 0.39, 0.105, 0.03)
    part(ivory, s * 0.17, 0.72, 1.2, 0.16, 0.02, 0.38)
    for (const [r, z, color] of [[0.11, 1.33, 0x899eab], [0.078, 1.498, black]]) {
      put(shell, tube, color, s * 0.41, -0.305, z, r, 0.35, r).rotation.x = Math.PI / 2
    }
  }
  part(red, 0, 0.61, 1.2, 2.06, 0.21, 0.41)
  part(navy, 0, 0.51, 1.22, 2, 0.065, 0.4)
  for (let i = 0; i < 4; i++) {
    const wheel = new Group()
    scene.add(wheel)
    for (const [r, width, color] of [[spec.radius, 0.43, black], [0.22, 0.45, navy], [0.16, 0.46, 0xffb519], [0.086, 0.47, black]]) {
      put(wheel, tube, color, 0, 0, 0, r, width, r).rotation.z = Math.PI / 2
    }
    for (const offset of [-0.11, 0.11]) {
      put(wheel, tube, 0x090e19, offset, 0, 0, 0.342, 0.034, 0.342).rotation.z = Math.PI / 2
    }
    wheels.push(wheel)
  }
  const shade = put(scene, ball, 0x26273c, 0, 0.016, 0, 1.33, 0.012, 1.75)
  return { shell, wheels, shade }
}

export function stage(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true })
  const scene = new Scene()
  const camera = new PerspectiveCamera(49, 1, 0.1, 280)
  const sky = document.createElement('canvas')
  sky.width = 2
  sky.height = 256
  const brush = sky.getContext('2d')
  const gradient = brush.createLinearGradient(0, 0, 0, 125)
  gradient.addColorStop(0, '#49b5ff')
  gradient.addColorStop(1, '#deffff')
  brush.fillStyle = gradient
  brush.fillRect(0, 0, 2, 256)
  scene.background = new CanvasTexture(sky)
  scene.background.colorSpace = SRGBColorSpace
  scene.fog = new Fog(0xc4eff9, 25, 121)
  scene.add(new HemisphereLight(0xfffaff, 0xc9dafa, 1.95))
  const sun = new DirectionalLight(0xfff1da, 1.96)
  sun.position.set(-10, 15, 6)
  scene.add(sun)
  landscape(scene)
  const { shell, wheels, shade } = kart(scene)
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.fov = camera.aspect < 0.9 ? 62 : 49
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(1.5, devicePixelRatio, 1550 / Math.max(innerWidth, innerHeight)))
    renderer.setSize(innerWidth, innerHeight, false)
  }
  resize()
  window.addEventListener('resize', resize)
  const aim = new Vector3()
  let offset = 1
  // Reuse the same geometry and materials. Only the local vehicle has physics.
  const copies = []
  function cloneKart() {
    const group = new Group()
    const body = shell.clone()
    body.position.set(0, 0.5455, 0)
    body.rotation.set(0, 0, 0)
    body.traverse(m => {
      if (m.material === mats.get(red)) {
        m.material = mats.get(navy)
      }
    })
    group.add(body)
    for (let i = 0; i < 4; i++) {
      const tire = wheels[i].clone()
      tire.position.set(i % 2 ? 0.87 : -0.87, spec.radius, i < 2 ? -0.86 : 0.86)
      tire.rotation.set(0, 0, 0)
      group.add(tire)
    }
    const shadow = shade.clone()
    shadow.position.set(0, 0.016, 0)
    group.add(shadow)
    scene.add(group)
    return group
  }
  function draw({ body, car }, cars, peer, now) {
    shell.position.copy(body.position)
    shell.quaternion.copy(body.quaternion)
    shade.position.set(body.position.x, 0.016, body.position.z)
    shade.rotation.y = shell.rotation.y
    wheels.forEach((wheel, i) => {
      car.updateWheelTransform(i)
      const pose = car.getWheelTransformWorld(i)
      wheel.position.copy(pose.position)
      wheel.quaternion.copy(pose.quaternion)
    })
    const { x, z } = body.position
    const mobile = camera.aspect < 0.9
    offset += ((Math.abs(z) < 0.01 ? 1 : 0) - offset) * 0.075
    camera.position.set(x + offset * (mobile ? 0.62 : 1.96), mobile ? 2.9 : 2.45, z + (mobile ? Math.max(7.2, 3.18 / camera.aspect) : 6.2))
    camera.lookAt(aim.set(x * 0.85 - offset * (mobile ? 0 : 0.69), mobile ? 1.29 : 1.23, z - 2.05))
    const desired = cars > 1 ? cars - 1 : peer ? 1 : 0
    while (copies.length < desired) copies.push(cloneKart())
    copies.forEach((other, i) => {
      other.visible = i < desired
      if (!other.visible) return
      if (cars === 1) {
        // Offset the remote image one lane so identical starts remain visible.
        other.position.set(peer.x + 2.65, 0, peer.z)
        other.rotation.y = peer.yaw
      } else {
        const row = Math.floor(i / 3)
        const lane = i === 6 ? 0 : i % 3 - 1
        const phase = now * 0.001 + i * 1.8
        other.position.set(lane * 3.25 + Math.sin(phase) * 0.32, 0,
          z - 6 - row * 5.5 + Math.cos(phase) * 0.75)
        other.rotation.y = 0.04 * Math.cos(phase)
      }
    })
    renderer.render(scene, camera)
  }
  draw.lost = () => renderer.getContext().isContextLost()
  return draw
}
