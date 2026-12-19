import '@testing-library/jest-dom/vitest'

// jsdom doesn't implement these, but Radix UI components (e.g. Select) call them
// during open/highlight/scroll handling -- without a no-op, any test that opens
// a Radix dropdown throws "not a function" from inside the library's effects.
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {}
}
if (!Element.prototype.hasPointerCapture) {
  Element.prototype.hasPointerCapture = () => false
}
if (!Element.prototype.setPointerCapture) {
  Element.prototype.setPointerCapture = () => {}
}
if (!Element.prototype.releasePointerCapture) {
  Element.prototype.releasePointerCapture = () => {}
}
