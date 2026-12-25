// The test browser knows <dialog> but cannot open it. This file teaches it: call fakeDialog() before the test.
export function fakeDialog() {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
}
