(() => {
  // ../linux/node_modules/@oligami/browser_wasi_shim-threads/dist/worker_background_worker.min.js
  function worker_background_worker_min_default() {
    let worker_background;
    class AllocatorUseArrayBuffer {
      share_arrays_memory;
      constructor(r = new SharedArrayBuffer(10485760)) {
        this.share_arrays_memory = r;
        let e = new Int32Array(this.share_arrays_memory);
        Atomics.store(e, 0, 0), Atomics.store(e, 1, 0), Atomics.store(e, 2, 12);
      }
      static init_self(r) {
        return new AllocatorUseArrayBuffer(r.share_arrays_memory);
      }
      async async_write(r, e, t) {
        let o = new Int32Array(this.share_arrays_memory);
        for (; ; ) {
          let { value: s } = Atomics.waitAsync(o, 0, 1);
          if ("timed-out" === (s instanceof Promise ? await s : s)) throw Error("timed-out lock");
          if (0 !== Atomics.compareExchange(o, 0, 0, 1)) continue;
          let i = this.write_inner(r, e, t);
          return Atomics.store(o, 0, 0), Atomics.notify(o, 0, 1), i;
        }
      }
      block_write(r, e, t) {
        for (; ; ) {
          let o = new Int32Array(this.share_arrays_memory);
          if ("timed-out" === Atomics.wait(o, 0, 1)) throw Error("timed-out lock");
          if (0 !== Atomics.compareExchange(o, 0, 0, 1)) continue;
          let s = this.write_inner(r, e, t);
          return Atomics.store(o, 0, 0), Atomics.notify(o, 0, 1), s;
        }
      }
      write_inner(r, e, t) {
        let o, s, i = new Int32Array(this.share_arrays_memory), a = new Uint8Array(this.share_arrays_memory);
        o = 0 === Atomics.add(i, 1, 1) ? Atomics.store(i, 2, 12) : Atomics.load(i, 2);
        let n = this.share_arrays_memory.byteLength, c = r.byteLength, l = o + c;
        if (n < l) throw Error("size is bigger than memory. \nTODO! fix memory limit. support big size another way.");
        if (r instanceof Uint8Array) s = r;
        else if (r instanceof Uint32Array) {
          let e2 = new ArrayBuffer(r.byteLength);
          new Uint32Array(e2).set(r), s = new Uint8Array(e2);
        }
        a.set(new Uint8Array(s), o), Atomics.store(i, 2, l);
        let m = new Int32Array(e);
        return Atomics.store(m, t, o), Atomics.store(m, t + 1, c), [o, c];
      }
      free(r, e) {
        Atomics.sub(new Int32Array(this.share_arrays_memory), 1, 1);
      }
      get_memory(r, e) {
        let t = new ArrayBuffer(e);
        return new Uint8Array(t).set(new Uint8Array(this.share_arrays_memory).slice(r, r + e)), t;
      }
      use_defined_memory(r, e, t) {
        new Uint8Array(this.share_arrays_memory).set(new Uint8Array(t).slice(0, e), r);
      }
      get_object() {
        return { share_arrays_memory: this.share_arrays_memory };
      }
    }
    let serialize = (r) => ({ message: r.message, name: r.name, stack: r.stack, cause: r.cause }), WorkerBackground = class r {
      override_object;
      allocator;
      lock;
      signature_input;
      workers = [void 0];
      start_worker;
      listen_holder;
      constructor(r2, e, t, o) {
        this.override_object = r2, this.lock = e ?? new SharedArrayBuffer(24), this.allocator = t ?? new AllocatorUseArrayBuffer(new SharedArrayBuffer(10240)), this.signature_input = o ?? new SharedArrayBuffer(24), this.listen_holder = this.listen();
      }
      static init_self(e, t) {
        return new r(e, t.lock, AllocatorUseArrayBuffer.init_self(t.allocator), t.signature_input);
      }
      assign_worker_id() {
        for (let r2 = 1; r2 < this.workers.length; r2++) if (void 0 === this.workers[r2]) return r2;
        return this.workers.push(void 0), this.workers.length - 1;
      }
      ref() {
        return { allocator: this.allocator.get_object(), lock: this.lock, signature_input: this.signature_input };
      }
      async listen() {
        let r2 = new Int32Array(this.lock);
        Atomics.store(r2, 0, 0), Atomics.store(r2, 1, 1);
        let e = new Int32Array(this.signature_input);
        for (; ; ) {
          let { value: t } = Atomics.waitAsync(r2, 1, 1);
          if (await t === "timed-out") throw Error("timed-out");
          let o = () => {
            let r3 = Atomics.load(e, 1), t2 = Atomics.load(e, 2), o2 = this.allocator.get_memory(r3, t2);
            return this.allocator.free(r3, t2), new Worker(new TextDecoder().decode(o2), { type: 1 === Atomics.load(e, 3) ? "module" : "classic" });
          }, s = () => {
            let r3 = Atomics.load(e, 4), t2 = Atomics.load(e, 5), o2 = this.allocator.get_memory(r3, t2);
            return this.allocator.free(r3, t2), JSON.parse(new TextDecoder().decode(o2));
          };
          switch (Atomics.load(e, 0)) {
            case 1: {
              let r3 = o(), t2 = s(), i = this.assign_worker_id();
              console.debug("new worker " + i), this.workers[i] = r3;
              let { promise: a, resolve: n } = Promise.withResolvers();
              r3.onmessage = async (r4) => {
                let { msg: e2 } = r4.data;
                if ("ready" === e2 && n(), "done" === e2 && (this.workers[i].terminate(), this.workers[i] = void 0, console.debug(`worker ${i} done so terminate`)), "error" === e2 || "exit" === e2) {
                  this.workers[i].terminate(), this.workers[i] = void 0;
                  let t3 = 0;
                  for (let r5 of this.workers) void 0 !== r5 && (r5.terminate(), "error" === e2 ? console.warn("wasi throw error but child process exists, terminate " + t3) : console.debug("wasi exit but child process exists, terminate " + t3)), t3++;
                  void 0 !== this.start_worker && (this.start_worker.terminate(), "error" === e2 ? console.warn("wasi throw error but wasi exists, terminate wasi") : console.debug("wasi exit but wasi exists, terminate wasi")), this.workers = [void 0], this.start_worker = void 0;
                  let o2 = new Int32Array(this.lock, 12);
                  if ("error" === e2) {
                    let e3 = r4.data.error, t4 = serialize(e3), [s2, i2] = await this.allocator.async_write(new TextEncoder().encode(JSON.stringify(t4)), this.lock, 4);
                    if (0 !== Atomics.compareExchange(o2, 0, 0, 1)) {
                      console.error("what happened?"), this.allocator.free(s2, i2);
                      return;
                    }
                    1 !== Atomics.notify(o2, 0) && (console.error(e3), this.allocator.free(s2, i2), Atomics.store(o2, 0, 0));
                  } else {
                    let e3 = r4.data.code;
                    if (0 !== Atomics.compareExchange(o2, 0, 0, 2)) return void console.error("what happened?");
                    Atomics.store(o2, 1, e3), 0 === Atomics.notify(o2, 0) && Atomics.store(o2, 0, 0);
                  }
                }
              }, r3.postMessage({ ...this.override_object, ...t2, worker_id: i, worker_background_ref: this.ref() }), await a, Atomics.store(e, 0, i);
              break;
            }
            case 2: {
              console.debug("start worker create"), this.start_worker = o();
              let r3 = s();
              this.start_worker.onmessage = async (r4) => {
                let { msg: e2 } = r4.data;
                if ("done" === e2) {
                  let r5 = 0;
                  for (let e4 of this.workers) void 0 !== e4 && (e4.terminate(), console.warn("wasi done but worker exists, terminate " + r5)), r5++;
                  this.start_worker.terminate(), this.start_worker = void 0;
                  let e3 = new Int32Array(this.lock, 12);
                  Atomics.store(e3, 0, 3), 0 === Atomics.notify(e3, 0) && Atomics.store(e3, 0, 0), console.debug("start worker done so terminate");
                }
                if ("error" === e2 || "exit" === e2) {
                  let t2 = 0;
                  for (let r5 of this.workers) void 0 !== r5 && (r5.terminate(), "error" === e2 ? console.warn("wasi throw error but worker exists, terminate " + t2) : console.debug("wasi exit but worker exists, terminate " + t2)), t2++;
                  void 0 !== this.start_worker && (this.start_worker.terminate(), "error" === e2 ? console.warn("wasi throw error but wasi exists, terminate start worker") : console.debug("wasi exit but wasi exists, terminate start worker")), this.workers = [void 0], this.start_worker = void 0;
                  let o2 = new Int32Array(this.lock, 12);
                  if ("error" === e2) {
                    let e3 = r4.data.error, t3 = serialize(e3), [s2, i] = await this.allocator.async_write(new TextEncoder().encode(JSON.stringify(t3)), this.lock, 4);
                    if (0 !== Atomics.compareExchange(o2, 0, 0, 1)) {
                      console.error("what happened?"), this.allocator.free(s2, i);
                      return;
                    }
                    if (0 === Atomics.notify(o2, 0)) throw this.allocator.free(s2, i), Atomics.store(o2, 0, 0), e3;
                  } else {
                    let e3 = r4.data.code;
                    if (0 !== Atomics.compareExchange(o2, 0, 0, 2)) return void console.error("what happened?");
                    Atomics.store(o2, 1, e3), 0 === Atomics.notify(o2, 0) && Atomics.store(o2, 0, 0);
                  }
                }
              }, this.start_worker.postMessage({ ...this.override_object, ...r3, worker_background_ref: this.ref() });
            }
          }
          Atomics.store(r2, 1, 1), Atomics.store(r2, 2, 0), 0 === Atomics.notify(r2, 2, 1) && console.warn("notify failed, waiter is late");
        }
      }
    };
    globalThis.onmessage = (r) => {
      let { override_object: e, worker_background_ref_object: t } = r.data;
      worker_background = WorkerBackground.init_self(e, t), postMessage("ready");
    };
  }

  // src/background.js
  worker_background_worker_min_default();
})();
