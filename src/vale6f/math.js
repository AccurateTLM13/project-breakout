// Numeric transforms only. Keep pose storage at JS double precision.
import { mat4, quat, vec3 } from 'gl-matrix'
export class V extends Array {
  constructor(x = 0, y = 0, z = 0) {
    super(3)
    this.set(x, y, z)
  }
  get x() {
    return this[0]
  }
  set x(n) {
    this[0] = n
  }
  get y() {
    return this[1]
  }
  set y(n) {
    this[1] = n
  }
  get z() {
    return this[2]
  }
  set z(n) {
    this[2] = n
  }
  set(x, y, z) {
    return vec3.set(this, x, y, z)
  }
  setScalar(x) {
    return this.set(x, x, x)
  }
  copy(v) {
    return this.set(v.x, v.y, v.z)
  }
  clone() {
    return new V(...this)
  }
  add(v) {
    return vec3.add(this, this, v)
  }
  sub(v) {
    return vec3.sub(this, this, v)
  }
  dot(v) {
    return vec3.dot(this, v)
  }
  norm() {
    return Math.sqrt(this.dot(this))
  }
  normalize() {
    return vec3.normalize(this, this)
  }
  addScaledVector(v, k) {
    return vec3.scaleAndAdd(this, this, v, k)
  }
  lerp(v, k) {
    return vec3.lerp(this, this, v, k)
  }
  lerpVectors(a, b, k) {
    return vec3.lerp(this, a, b, k)
  }
  applyQuaternion(q) {
    return vec3.transformQuat(this, this, q)
  }
  applyMatrix4(m) {
    return vec3.transformMat4(this, this, m.elements)
  }
  setFromMatrixPosition(m) {
    return mat4.getTranslation(this, m.elements)
  }
  transformDirection(m, unit = true) {
    const a = m.elements,
      [x, y, z] = this
    this.set(a[0] * x + a[4] * y + a[8] * z, a[1] * x + a[5] * y + a[9] * z, a[2] * x + a[6] * y + a[10] * z)
    return unit ? this.normalize() : this
  }
}
export class Q extends Array {
  constructor() {
    super(4)
    this.identity()
  }
  identity() {
    return quat.identity(this)
  }
  copy(q) {
    return quat.copy(this, q)
  }
  clone() {
    return new Q().copy(this)
  }
  invert() {
    return quat.invert(this, this)
  }
  multiply(q) {
    return quat.multiply(this, this, q)
  }
  premultiply(q) {
    return quat.multiply(this, q, this)
  }
  setFromAxisAngle(v, t) {
    return quat.setAxisAngle(this, v, t)
  }
  setFromUnitVectors(a, b) {
    return quat.rotationTo(this, a, b)
  }
  setFromRotationMatrix(m) {
    const a = m.elements
    quat.fromMat3(this, [a[0], a[1], a[2], a[4], a[5], a[6], a[8], a[9], a[10]])
    return quat.normalize(this, this)
  }
  slerp(q, k) {
    quat.slerp(this, this, q, k)
    return quat.normalize(this, this)
  }
}
export class M {
  constructor() {
    this.elements = mat4.identity(new Float64Array(16))
  }
  copy(m) {
    this.elements.set(m.elements)
    return this
  }
  clone() {
    return new M().copy(this)
  }
  invert() {
    if (!mat4.invert(this.elements, this.elements)) throw Error('Singular pose')
    return this
  }
  multiply(m) {
    mat4.multiply(this.elements, this.elements, m.elements)
    return this
  }
  makeScale(...s) {
    mat4.fromScaling(this.elements, s)
    return this
  }
  setPosition(v) {
    this.elements.set(v, 12)
    return this
  }
  compose(p, q, s) {
    mat4.fromRotationTranslationScale(this.elements, q, p, s)
    return this
  }
  extractRotation(m) {
    const s = mat4.getScaling(new V(), m.elements)
    mat4.scale(this.elements, m.elements, vec3.inverse(s, s))
    return this
  }
  decompose(p, q, s) {
    mat4.getScaling(s, this.elements)
    p.setFromMatrixPosition(this)
    q.setFromRotationMatrix(new M().extractRotation(this))
  }
}
