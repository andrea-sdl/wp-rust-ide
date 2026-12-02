(() => {
  // ../linux/node_modules/@oligami/browser_wasi_shim-threads/dist/browser-wasi-shim-threads.es.js
  var CLOCKID_REALTIME = 0;
  var CLOCKID_MONOTONIC = 1;
  var ERRNO_SUCCESS = 0;
  var ERRNO_BADF = 8;
  var ERRNO_INVAL = 28;
  var ERRNO_NAMETOOLONG = 37;
  var ERRNO_NOSYS = 52;
  var ERRNO_NOTSUP = 58;
  var Iovec = class _Iovec {
    static read_bytes(view, ptr) {
      const iovec = new _Iovec();
      iovec.buf = view.getUint32(ptr, true);
      iovec.buf_len = view.getUint32(ptr + 4, true);
      return iovec;
    }
    static read_bytes_array(view, ptr, len) {
      const iovecs = [];
      for (let i = 0; i < len; i++) {
        iovecs.push(_Iovec.read_bytes(view, ptr + 8 * i));
      }
      return iovecs;
    }
  };
  var Ciovec = class _Ciovec {
    static read_bytes(view, ptr) {
      const iovec = new _Ciovec();
      iovec.buf = view.getUint32(ptr, true);
      iovec.buf_len = view.getUint32(ptr + 4, true);
      return iovec;
    }
    static read_bytes_array(view, ptr, len) {
      const iovecs = [];
      for (let i = 0; i < len; i++) {
        iovecs.push(_Ciovec.read_bytes(view, ptr + 8 * i));
      }
      return iovecs;
    }
  };
  var Fdstat = class {
    write_bytes(view, ptr) {
      view.setUint8(ptr, this.fs_filetype);
      view.setUint16(ptr + 2, this.fs_flags, true);
      view.setBigUint64(ptr + 8, this.fs_rights_base, true);
      view.setBigUint64(ptr + 16, this.fs_rights_inherited, true);
    }
    constructor(filetype, flags) {
      this.fs_rights_base = 0n;
      this.fs_rights_inherited = 0n;
      this.fs_filetype = filetype;
      this.fs_flags = flags;
    }
  };
  var Filestat = class {
    write_bytes(view, ptr) {
      view.setBigUint64(ptr, this.dev, true);
      view.setBigUint64(ptr + 8, this.ino, true);
      view.setUint8(ptr + 16, this.filetype);
      view.setBigUint64(ptr + 24, this.nlink, true);
      view.setBigUint64(ptr + 32, this.size, true);
      view.setBigUint64(ptr + 38, this.atim, true);
      view.setBigUint64(ptr + 46, this.mtim, true);
      view.setBigUint64(ptr + 52, this.ctim, true);
    }
    constructor(ino, filetype, size) {
      this.dev = 0n;
      this.nlink = 0n;
      this.atim = 0n;
      this.mtim = 0n;
      this.ctim = 0n;
      this.ino = ino;
      this.filetype = filetype;
      this.size = size;
    }
  };
  var EVENTTYPE_CLOCK = 0;
  var SUBCLOCKFLAGS_SUBSCRIPTION_CLOCK_ABSTIME = 1 << 0;
  var Subscription = class _Subscription {
    static read_bytes(view, ptr) {
      return new _Subscription(
        view.getBigUint64(ptr, true),
        view.getUint8(ptr + 8),
        view.getUint32(ptr + 16, true),
        view.getBigUint64(ptr + 24, true),
        view.getUint16(ptr + 36, true)
      );
    }
    constructor(userdata, eventtype, clockid, timeout, flags) {
      this.userdata = userdata;
      this.eventtype = eventtype;
      this.clockid = clockid;
      this.timeout = timeout;
      this.flags = flags;
    }
  };
  var Event = class {
    write_bytes(view, ptr) {
      view.setBigUint64(ptr, this.userdata, true);
      view.setUint16(ptr + 8, this.error, true);
      view.setUint8(ptr + 10, this.eventtype);
    }
    constructor(userdata, error, eventtype) {
      this.userdata = userdata;
      this.error = error;
      this.eventtype = eventtype;
    }
  };
  var Debug = class Debug2 {
    enable(enabled) {
      this.log = createLogger(enabled === void 0 ? true : enabled, this.prefix);
    }
    get enabled() {
      return this.isEnabled;
    }
    constructor(isEnabled) {
      this.isEnabled = isEnabled;
      this.prefix = "wasi:";
      this.enable(isEnabled);
    }
  };
  function createLogger(enabled, prefix) {
    if (enabled) {
      const a = console.log.bind(console, "%c%s", "color: #265BA0", prefix);
      return a;
    } else {
      return () => {
      };
    }
  }
  new Debug(false);
  var WASIProcExit = class extends Error {
    constructor(code) {
      super("exit with exit code " + code);
      this.code = code;
    }
  };
  var AllocatorUseArrayBuffer = class _AllocatorUseArrayBuffer {
    share_arrays_memory;
    constructor(share_arrays_memory = new SharedArrayBuffer(10 * 1024 * 1024)) {
      this.share_arrays_memory = share_arrays_memory;
      const view = new Int32Array(this.share_arrays_memory);
      Atomics.store(view, 0, 0);
      Atomics.store(view, 1, 0);
      Atomics.store(view, 2, 12);
    }
    static init_self(sl) {
      return new _AllocatorUseArrayBuffer(sl.share_arrays_memory);
    }
    async async_write(data, memory, ret_ptr) {
      const view = new Int32Array(this.share_arrays_memory);
      while (true) {
        let lock;
        const { value } = Atomics.waitAsync(view, 0, 1);
        if (value instanceof Promise) {
          lock = await value;
        } else {
          lock = value;
        }
        if (lock === "timed-out") {
          throw new Error("timed-out lock");
        }
        const old = Atomics.compareExchange(view, 0, 0, 1);
        if (old !== 0) {
          continue;
        }
        const ret = this.write_inner(data, memory, ret_ptr);
        Atomics.store(view, 0, 0);
        Atomics.notify(view, 0, 1);
        return ret;
      }
    }
    block_write(data, memory, ret_ptr) {
      while (true) {
        const view = new Int32Array(this.share_arrays_memory);
        const lock = Atomics.wait(view, 0, 1);
        if (lock === "timed-out") {
          throw new Error("timed-out lock");
        }
        const old = Atomics.compareExchange(view, 0, 0, 1);
        if (old !== 0) {
          continue;
        }
        const ret = this.write_inner(data, memory, ret_ptr);
        Atomics.store(view, 0, 0);
        Atomics.notify(view, 0, 1);
        return ret;
      }
    }
    write_inner(data, memory, ret_ptr) {
      const view = new Int32Array(this.share_arrays_memory);
      const view8 = new Uint8Array(this.share_arrays_memory);
      const old_num = Atomics.add(view, 1, 1);
      let share_arrays_memory_kept;
      if (old_num === 0) {
        share_arrays_memory_kept = Atomics.store(view, 2, 12);
      } else {
        share_arrays_memory_kept = Atomics.load(view, 2);
      }
      const memory_len = this.share_arrays_memory.byteLength;
      const len = data.byteLength;
      const new_memory_len = share_arrays_memory_kept + len;
      if (memory_len < new_memory_len) {
        throw new Error("size is bigger than memory. \nTODO! fix memory limit. support big size another way.");
      }
      let data8;
      if (data instanceof Uint8Array) {
        data8 = data;
      } else if (data instanceof Uint32Array) {
        const tmp = new ArrayBuffer(data.byteLength);
        new Uint32Array(tmp).set(data);
        data8 = new Uint8Array(tmp);
      }
      view8.set(new Uint8Array(data8), share_arrays_memory_kept);
      Atomics.store(view, 2, new_memory_len);
      const memory_view = new Int32Array(memory);
      Atomics.store(memory_view, ret_ptr, share_arrays_memory_kept);
      Atomics.store(memory_view, ret_ptr + 1, len);
      return [share_arrays_memory_kept, len];
    }
    free(_pointer, _len) {
      Atomics.sub(new Int32Array(this.share_arrays_memory), 1, 1);
    }
    get_memory(ptr, len) {
      const data = new ArrayBuffer(len);
      const view = new Uint8Array(data);
      view.set(new Uint8Array(this.share_arrays_memory).slice(ptr, ptr + len));
      return data;
    }
    use_defined_memory(ptr, len, data) {
      const memory = new Uint8Array(this.share_arrays_memory);
      memory.set(new Uint8Array(data).slice(0, len), ptr);
    }
    get_object() {
      return { share_arrays_memory: this.share_arrays_memory };
    }
  };
  var ToRefSenderUseArrayBuffer = class {
    share_arrays_memory;
    data_size;
    constructor(data_size, max_share_arrays_memory = 100 * 1024, share_arrays_memory) {
      this.data_size = data_size;
      if (share_arrays_memory) {
        this.share_arrays_memory = share_arrays_memory;
      } else {
        this.share_arrays_memory = new SharedArrayBuffer(max_share_arrays_memory);
      }
      const view = new Int32Array(this.share_arrays_memory);
      Atomics.store(view, 0, 0);
      Atomics.store(view, 1, 0);
      Atomics.store(view, 2, 12);
    }
    static init_self_inner(sl) {
      return { data_size: sl.data_size, max_share_arrays_memory: sl.share_arrays_memory.byteLength, share_arrays_memory: sl.share_arrays_memory };
    }
    async async_lock() {
      const view = new Int32Array(this.share_arrays_memory);
      while (true) {
        let lock;
        const { value } = Atomics.waitAsync(view, 0, 1);
        if (value instanceof Promise) {
          lock = await value;
        } else {
          lock = value;
        }
        if (lock === "timed-out") {
          throw new Error("timed-out lock");
        }
        const old = Atomics.compareExchange(view, 0, 0, 1);
        if (old !== 0) {
          continue;
        }
        break;
      }
    }
    block_lock() {
      while (true) {
        const view = new Int32Array(this.share_arrays_memory);
        const lock = Atomics.wait(view, 0, 1);
        if (lock === "timed-out") {
          throw new Error("timed-out lock");
        }
        const old = Atomics.compareExchange(view, 0, 0, 1);
        if (old !== 0) {
          continue;
        }
        break;
      }
    }
    release_lock() {
      const view = new Int32Array(this.share_arrays_memory);
      Atomics.store(view, 0, 0);
      Atomics.notify(view, 0, 1);
    }
    async async_send(targets, data) {
      await this.async_lock();
      const view = new Int32Array(this.share_arrays_memory);
      const used_len = Atomics.load(view, 2);
      const data_len = data.byteLength;
      if (data_len !== this.data_size) {
        throw new Error(`invalid data size: ${data_len} !== ${this.data_size}`);
      }
      const new_used_len = used_len + data_len + 8 + targets.length * 4;
      if (new_used_len > this.share_arrays_memory.byteLength) {
        throw new Error("over memory");
      }
      Atomics.store(view, 2, new_used_len);
      const header = new Int32Array(this.share_arrays_memory, used_len);
      header[0] = targets.length;
      header[1] = targets.length;
      header.set(targets, 2);
      const data_view = new Uint32Array(this.share_arrays_memory, used_len + 8 + targets.length * 4);
      data_view.set(data);
      Atomics.add(view, 1, 1);
      this.release_lock();
    }
    get_data(id) {
      const view = new Int32Array(this.share_arrays_memory);
      const data_num_tmp = Atomics.load(view, 1);
      if (data_num_tmp === 0) {
        return void 0;
      }
      this.block_lock();
      const data_num = Atomics.load(view, 1);
      const return_data = [];
      let offset = 12;
      for (let i = 0; i < data_num; i++) {
        const header = new Int32Array(this.share_arrays_memory, offset);
        const target_num = header[1];
        const targets = new Int32Array(this.share_arrays_memory, offset + 8, target_num);
        const data_len = this.data_size;
        if (targets.includes(id)) {
          const data = new Uint32Array(this.share_arrays_memory, offset + 8 + target_num * 4, data_len / 4);
          return_data.push(new Uint32Array([...data]));
          const target_index = targets.indexOf(id);
          Atomics.store(targets, target_index, -1);
          const old_left_targets_num = Atomics.sub(header, 0, 1);
          if (old_left_targets_num === 1) {
            Atomics.sub(view, 1, 1);
            const used_len = Atomics.load(view, 2);
            const new_used_len = used_len - data_len - 8 - target_num * 4;
            Atomics.store(view, 2, new_used_len);
            const next_data_offset = offset + data_len + 8 + target_num * 4;
            const next_tail = new Int32Array(this.share_arrays_memory, next_data_offset);
            const now_tail = new Int32Array(this.share_arrays_memory, offset);
            now_tail.set(next_tail);
          } else {
            offset += data_len + 8 + target_num * 4;
          }
        } else {
          offset += data_len + 8 + target_num * 4;
        }
      }
      if (offset !== Atomics.load(view, 2)) {
        throw new Error(`invalid offset: ${offset} !== ${Atomics.load(view, 2)}`);
      }
      this.release_lock();
      return return_data;
    }
  };
  var FdCloseSenderUseArrayBuffer = class _FdCloseSenderUseArrayBuffer extends ToRefSenderUseArrayBuffer {
    constructor(max_share_arrays_memory, share_arrays_memory) {
      super(4, max_share_arrays_memory, share_arrays_memory);
    }
    async send(targets, fd) {
      if (targets === void 0 || targets.length === 0) {
        throw new Error("targets is empty");
      }
      await this.async_send(targets, new Uint32Array([fd]));
    }
    get(id) {
      const data = this.get_data(id);
      if (data === void 0) {
        return void 0;
      }
      const array = [];
      for (const i of data) {
        array.push(i[0]);
      }
      return array;
    }
    static init_self(sl) {
      const sel = ToRefSenderUseArrayBuffer.init_self_inner(sl);
      return new _FdCloseSenderUseArrayBuffer(sel.max_share_arrays_memory, sel.share_arrays_memory);
    }
  };
  var fd_func_sig_u32_size = 18;
  var fd_func_sig_bytes = fd_func_sig_u32_size * 4;
  function gen_wasi_filestat(dev, ino, filetype, nlink, size, atim, mtim, ctim) {
    const file_stat = new Filestat(ino, filetype, size);
    file_stat.dev = dev;
    file_stat.ino = ino;
    file_stat.filetype = filetype;
    file_stat.nlink = nlink;
    file_stat.size = size;
    file_stat.atim = atim;
    file_stat.mtim = mtim;
    file_stat.ctim = ctim;
    return file_stat;
  }
  var WASIFarmRef = class {
    stdin;
    stdout;
    stderr;
    id;
    fd_close_receiver;
    default_fds = [];
    async send(targets, fd) {
      await this.fd_close_receiver.send(targets, fd);
    }
    get(id) {
      return this.fd_close_receiver.get(id);
    }
    constructor(stdin, stdout, stderr, fd_close_receiver, default_fds) {
      this.stdin = stdin;
      this.stdout = stdout;
      this.stderr = stderr;
      this.fd_close_receiver = fd_close_receiver;
      if (default_fds !== void 0) {
        this.default_fds = default_fds;
      }
    }
    get_stdin() {
      return this.stdin;
    }
    get_stdout() {
      return this.stdout;
    }
    get_stderr() {
      return this.stderr;
    }
  };
  var WASIFarmRefUseArrayBuffer = class _WASIFarmRefUseArrayBuffer extends WASIFarmRef {
    allocator;
    lock_fds;
    fds_len_and_num;
    fd_func_sig;
    base_func_util;
    constructor(allocator, lock_fds, fds_len_and_num, fd_func_sig, base_func_util, fd_close_receiver, stdin, stdout, stderr, default_fds) {
      super(stdin, stdout, stderr, FdCloseSenderUseArrayBuffer.init_self(fd_close_receiver), default_fds);
      this.allocator = AllocatorUseArrayBuffer.init_self(allocator);
      this.lock_fds = lock_fds;
      this.fd_func_sig = fd_func_sig;
      this.base_func_util = base_func_util;
      this.fds_len_and_num = fds_len_and_num;
    }
    get_fds_len() {
      const view = new Int32Array(this.fds_len_and_num);
      return Atomics.load(view, 0);
    }
    static init_self(sl) {
      return new _WASIFarmRefUseArrayBuffer(sl.allocator, sl.lock_fds, sl.fds_len_and_num, sl.fd_func_sig, sl.base_func_util, sl.fd_close_receiver, sl.stdin, sl.stdout, sl.stderr, sl.default_fds);
    }
    set_id() {
      const view = new Int32Array(this.fds_len_and_num);
      const id = Atomics.add(view, 1, 1);
      this.id = id;
      return id;
    }
    base_func_locker() {
      return new Int32Array(this.base_func_util);
    }
    base_func_park_locker() {
      return new Int32Array(this.base_func_util, 12);
    }
    lock_base_func() {
      const view = this.base_func_locker();
      while (true) {
        const lock = Atomics.wait(view, 0, 1);
        if (lock === "timed-out") {
          throw new Error("timed-out lock");
        }
        const old = Atomics.compareExchange(view, 0, 0, 1);
        if (old === 0) {
          break;
        }
      }
    }
    call_base_func() {
      const view = this.base_func_locker();
      Atomics.store(view, 2, 1);
      Atomics.store(view, 1, 0);
      Atomics.notify(view, 1, 1);
    }
    wait_base_func() {
      const view = this.base_func_locker();
      const lock = Atomics.wait(view, 2, 1);
      if (lock === "timed-out") {
        throw new Error("timed-out lock");
      }
    }
    release_base_func() {
      const view = this.base_func_locker();
      Atomics.store(view, 0, 0);
      Atomics.notify(view, 0, 1);
    }
    set_park_fds_map(fds) {
      this.lock_base_func();
      const view = this.base_func_park_locker();
      Atomics.store(view, 0, 0);
      const fds_array = new Uint32Array(fds);
      this.allocator.block_write(fds_array, this.base_func_util, 1 + 3);
      Atomics.store(view, 3, this.id);
      this.call_base_func();
      this.wait_base_func();
      this.release_base_func();
    }
    key = Math.round(Math.random() * 100);
    lock_fd(fd) {
      const view = new Int32Array(this.lock_fds, fd * 12);
      while (true) {
        const now_value = Atomics.load(view, 0);
        if (now_value !== 0) {
          const value = Atomics.wait(view, 0, now_value);
          if (value === "timed-out") {
            console.error("lock_fd timed-out");
            continue;
          }
        }
        const old = Atomics.compareExchange(view, 0, 0, 1);
        if (old === 0) {
          return;
        }
      }
    }
    release_fd(fd) {
      const view = new Int32Array(this.lock_fds, fd * 12);
      const before = Atomics.exchange(view, 0, 0);
      if (before !== 1) {
        console.error("what happened? before", before);
      }
      Atomics.notify(view, 0, 1);
    }
    lock_double_fd(fd1, fd2) {
      if (fd1 === fd2) {
        this.lock_fd(fd1);
        return;
      }
      const view = new Int32Array(this.lock_fds);
      while (true) {
        const now_value1 = Atomics.load(view, fd1 * 3);
        const value = Atomics.wait(view, fd1 * 3, now_value1);
        if (value === "timed-out") {
          console.error("lock_double_fd timed-out");
          continue;
        }
        const old1 = Atomics.exchange(view, fd1 * 3, 2);
        if (old1 === 0) {
          const now_value2 = Atomics.load(view, fd2 * 3);
          if (now_value2 === 2) {
            if (fd1 < fd2) {
              Atomics.store(view, fd1 * 3, 0);
              Atomics.notify(view, fd1 * 3, 1);
              continue;
            }
          }
          const value2 = Atomics.wait(view, fd2 * 3, now_value2);
          if (value2 === "timed-out") {
            console.error("lock_double_fd timed-out");
            continue;
          }
          const old2 = Atomics.exchange(view, fd2 * 3, 2);
          if (old2 === 0) {
            return;
          }
          Atomics.store(view, fd1 * 3, 0);
          Atomics.notify(view, fd1 * 3, 1);
        }
      }
    }
    release_double_fd(fd1, fd2) {
      if (fd1 === fd2) {
        this.release_fd(fd1);
        return;
      }
      const view = new Int32Array(this.lock_fds);
      Atomics.store(view, fd1 * 3, 0);
      Atomics.notify(view, fd1 * 3, 1);
      Atomics.store(view, fd2 * 3, 0);
      Atomics.notify(view, fd2 * 3, 1);
    }
    invoke_fd_func(fd) {
      if (fd === void 0) {
        return false;
      }
      const view = new Int32Array(this.lock_fds, fd * 12);
      Atomics.store(view, 2, 1);
      Atomics.store(view, 1, 0);
      const n = Atomics.notify(view, 1);
      if (n === 1) {
        return true;
      }
      if (n === 0) {
        const len = this.get_fds_len();
        if (len <= fd) {
          console.error("invoke_fd_func notify len failed:", n);
          Atomics.store(view, 2, 0);
          Atomics.store(view, 1, 1);
          return false;
        }
        console.warn("invoke_func_loop is late");
        return true;
      }
      console.error("invoke_fd_func notify too:", n);
      return false;
    }
    wait_fd_func(fd) {
      const view = new Int32Array(this.lock_fds, fd * 12);
      const value = Atomics.wait(view, 2, 1);
      if (value === "timed-out") {
        console.error("wait call park_fd_func timed-out");
      }
    }
    call_fd_func(fd) {
      if (!this.invoke_fd_func(fd)) {
        return false;
      }
      this.wait_fd_func(fd);
      return true;
    }
    get_error(fd) {
      const func_sig_view_i32 = new Int32Array(this.fd_func_sig, fd * fd_func_sig_bytes);
      const errno_offset = fd_func_sig_u32_size - 1;
      return Atomics.load(func_sig_view_i32, errno_offset);
    }
    fd_advise(fd) {
      this.lock_fd(fd);
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, fd * fd_func_sig_bytes);
      Atomics.store(func_sig_view_u32, 0, 7);
      Atomics.store(func_sig_view_u32, 1, fd);
      if (!this.call_fd_func(fd)) {
        this.release_fd(fd);
        return ERRNO_BADF;
      }
      const error = this.get_error(fd);
      this.release_fd(fd);
      return error;
    }
    fd_allocate(fd, offset, len) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u64 = new BigUint64Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 8);
      Atomics.store(func_sig_view_u32, 1, fd);
      Atomics.store(func_sig_view_u64, 1, offset);
      Atomics.store(func_sig_view_u64, 2, len);
      if (!this.call_fd_func(fd)) {
        this.release_fd(fd);
        return ERRNO_BADF;
      }
      const error = this.get_error(fd);
      this.release_fd(fd);
      return error;
    }
    fd_close(fd) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 9);
      Atomics.store(func_sig_view_u32, 1, fd);
      if (!this.call_fd_func(fd)) {
        this.release_fd(fd);
        return ERRNO_BADF;
      }
      const error = this.get_error(fd);
      this.release_fd(fd);
      return error;
    }
    fd_datasync(fd) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 10);
      Atomics.store(func_sig_view_u32, 1, fd);
      if (!this.call_fd_func(fd)) {
        this.release_fd(fd);
        return ERRNO_BADF;
      }
      const error = this.get_error(fd);
      this.release_fd(fd);
      return error;
    }
    fd_fdstat_get(fd) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u8 = new Uint8Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u16 = new Uint16Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u64 = new BigUint64Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 11);
      Atomics.store(func_sig_view_u32, 1, fd);
      if (!this.call_fd_func(fd)) {
        this.release_fd(fd);
        return [void 0, ERRNO_BADF];
      }
      const error = this.get_error(fd);
      if (error !== ERRNO_SUCCESS) {
        this.release_fd(fd);
        return [void 0, error];
      }
      const fs_filetype = Atomics.load(func_sig_view_u8, 0);
      const fs_flags = Atomics.load(func_sig_view_u16, 2);
      const fs_rights_base = Atomics.load(func_sig_view_u64, 1);
      const fs_rights_inheriting = Atomics.load(func_sig_view_u64, 2);
      this.release_fd(fd);
      const fd_stat = new Fdstat(fs_filetype, fs_flags);
      fd_stat.fs_rights_base = fs_rights_base;
      fd_stat.fs_rights_inherited = fs_rights_inheriting;
      return [fd_stat, error];
    }
    fd_fdstat_set_flags(fd, flags) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u16 = new Uint16Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 12);
      Atomics.store(func_sig_view_u32, 1, fd);
      Atomics.store(func_sig_view_u16, 4, flags);
      if (!this.call_fd_func(fd)) {
        this.release_fd(fd);
        return ERRNO_BADF;
      }
      const error = this.get_error(fd);
      this.release_fd(fd);
      return error;
    }
    fd_fdstat_set_rights(fd, fs_rights_base, fs_rights_inheriting) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u64 = new BigUint64Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 13);
      Atomics.store(func_sig_view_u32, 1, fd);
      Atomics.store(func_sig_view_u64, 1, fs_rights_base);
      Atomics.store(func_sig_view_u64, 2, fs_rights_inheriting);
      if (!this.call_fd_func(fd)) {
        this.release_fd(fd);
        return ERRNO_BADF;
      }
      const error = this.get_error(fd);
      this.release_fd(fd);
      return error;
    }
    fd_filestat_get(fd) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u8 = new Uint8Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u64 = new BigUint64Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 14);
      Atomics.store(func_sig_view_u32, 1, fd);
      if (!this.call_fd_func(fd)) {
        this.release_fd(fd);
        return [void 0, ERRNO_BADF];
      }
      const error = this.get_error(fd);
      if (error !== ERRNO_SUCCESS) {
        this.release_fd(fd);
        return [void 0, error];
      }
      const fs_dev = Atomics.load(func_sig_view_u64, 0);
      const fs_ino = Atomics.load(func_sig_view_u64, 1);
      const fs_filetype = Atomics.load(func_sig_view_u8, 16);
      const fs_nlink = Atomics.load(func_sig_view_u64, 3);
      const fs_size = Atomics.load(func_sig_view_u64, 4);
      const fs_atim = Atomics.load(func_sig_view_u64, 5);
      const fs_mtim = Atomics.load(func_sig_view_u64, 6);
      const fs_ctim = Atomics.load(func_sig_view_u64, 7);
      this.release_fd(fd);
      const file_stat = gen_wasi_filestat(fs_dev, fs_ino, fs_filetype, fs_nlink, fs_size, fs_atim, fs_mtim, fs_ctim);
      return [file_stat, error];
    }
    fd_filestat_set_size(fd, size) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u64 = new BigUint64Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 15);
      Atomics.store(func_sig_view_u32, 1, fd);
      Atomics.store(func_sig_view_u64, 1, size);
      if (!this.call_fd_func(fd)) {
        this.release_fd(fd);
        return ERRNO_BADF;
      }
      const error = this.get_error(fd);
      this.release_fd(fd);
      return error;
    }
    fd_filestat_set_times(fd, st_atim, st_mtim, fst_flags) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u16 = new Uint16Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u64 = new BigUint64Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 16);
      Atomics.store(func_sig_view_u32, 1, fd);
      Atomics.store(func_sig_view_u64, 1, st_atim);
      Atomics.store(func_sig_view_u64, 2, st_mtim);
      Atomics.store(func_sig_view_u16, 12, fst_flags);
      if (!this.call_fd_func(fd)) {
        this.release_fd(fd);
        return ERRNO_BADF;
      }
      const error = this.get_error(fd);
      this.release_fd(fd);
      return error;
    }
    fd_pread(fd, iovs, offset) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u64 = new BigUint64Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 17);
      Atomics.store(func_sig_view_u32, 1, fd);
      const [ptr, len] = this.allocator.block_write(iovs, this.fd_func_sig, fd * fd_func_sig_u32_size + 2);
      Atomics.store(func_sig_view_u64, 2, offset);
      if (!this.call_fd_func(fd)) {
        this.allocator.free(ptr, len);
        this.release_fd(fd);
        return [void 0, ERRNO_BADF];
      }
      const error = this.get_error(fd);
      const nread = Atomics.load(func_sig_view_u32, 0);
      const buf_ptr = Atomics.load(func_sig_view_u32, 1);
      const buf_len = Atomics.load(func_sig_view_u32, 2);
      this.release_fd(fd);
      if (error === ERRNO_BADF) {
        this.allocator.free(buf_ptr, buf_len);
        return [void 0, error];
      }
      const buf = new Uint8Array(this.allocator.get_memory(buf_ptr, buf_len));
      if (nread !== buf_len) {
        console.error("pread nread !== buf_len");
      }
      this.allocator.free(buf_ptr, buf_len);
      return [[nread, buf], error];
    }
    fd_prestat_get(fd) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 18);
      Atomics.store(func_sig_view_u32, 1, fd);
      if (!this.call_fd_func(fd)) {
        this.release_fd(fd);
        return [void 0, ERRNO_BADF];
      }
      const error = this.get_error(fd);
      if (error !== ERRNO_SUCCESS) {
        this.release_fd(fd);
        return [void 0, error];
      }
      const pr_tag = Atomics.load(func_sig_view_u32, 0);
      const pr_name_len = Atomics.load(func_sig_view_u32, 1);
      this.release_fd(fd);
      return [[pr_tag, pr_name_len], error];
    }
    fd_prestat_dir_name(fd, path_len) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 19);
      Atomics.store(func_sig_view_u32, 1, fd);
      Atomics.store(func_sig_view_u32, 2, path_len);
      if (!this.call_fd_func(fd)) {
        this.release_fd(fd);
        return [void 0, ERRNO_BADF];
      }
      const error = this.get_error(fd);
      const ret_path_ptr = Atomics.load(func_sig_view_u32, 0);
      const ret_path_len = Atomics.load(func_sig_view_u32, 1);
      this.release_fd(fd);
      if (error !== ERRNO_SUCCESS && error !== ERRNO_NAMETOOLONG) {
        this.allocator.free(ret_path_ptr, ret_path_len);
        return [void 0, error];
      }
      const ret_path = new Uint8Array(this.allocator.get_memory(ret_path_ptr, ret_path_len));
      this.allocator.free(ret_path_ptr, ret_path_len);
      return [ret_path, error];
    }
    fd_pwrite(fd, write_data, offset) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u64 = new BigUint64Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 20);
      Atomics.store(func_sig_view_u32, 1, fd);
      const [ptr, len] = this.allocator.block_write(write_data, this.fd_func_sig, fd * fd_func_sig_u32_size + 2);
      Atomics.store(func_sig_view_u64, 2, offset);
      if (!this.call_fd_func(fd)) {
        this.allocator.free(ptr, len);
        this.release_fd(fd);
        return [void 0, ERRNO_BADF];
      }
      const error = this.get_error(fd);
      if (error === ERRNO_BADF) {
        this.release_fd(fd);
        return [void 0, error];
      }
      const nwritten = Atomics.load(func_sig_view_u32, 0);
      this.release_fd(fd);
      return [nwritten, error];
    }
    fd_read(fd, iovs) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 21);
      Atomics.store(func_sig_view_u32, 1, fd);
      const [ptr, len] = this.allocator.block_write(iovs, this.fd_func_sig, fd * fd_func_sig_u32_size + 2);
      if (!this.call_fd_func(fd)) {
        this.allocator.free(ptr, len);
        this.release_fd(fd);
        return [void 0, ERRNO_BADF];
      }
      const error = this.get_error(fd);
      const nread = Atomics.load(func_sig_view_u32, 0);
      const buf_ptr = Atomics.load(func_sig_view_u32, 1);
      const buf_len = Atomics.load(func_sig_view_u32, 2);
      this.release_fd(fd);
      if (error === ERRNO_BADF) {
        this.allocator.free(buf_ptr, buf_len);
        return [void 0, error];
      }
      const buf = new Uint8Array(this.allocator.get_memory(buf_ptr, buf_len));
      if (nread !== buf_len) {
        console.error("read nread !== buf_len");
      }
      this.allocator.free(buf_ptr, buf_len);
      return [[nread, buf], error];
    }
    fd_readdir(fd, limit_buf_len, cookie) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u64 = new BigUint64Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 22);
      Atomics.store(func_sig_view_u32, 1, fd);
      Atomics.store(func_sig_view_u32, 2, limit_buf_len);
      Atomics.store(func_sig_view_u64, 2, cookie);
      if (!this.call_fd_func(fd)) {
        this.release_fd(fd);
        return [void 0, ERRNO_BADF];
      }
      const error = this.get_error(fd);
      const buf_ptr = Atomics.load(func_sig_view_u32, 0);
      const buf_len = Atomics.load(func_sig_view_u32, 1);
      const buf_used = Atomics.load(func_sig_view_u32, 2);
      this.release_fd(fd);
      if (error === ERRNO_BADF) {
        this.allocator.free(buf_ptr, buf_len);
        return [void 0, error];
      }
      const buf = new Uint8Array(this.allocator.get_memory(buf_ptr, buf_len));
      this.allocator.free(buf_ptr, buf_len);
      return [[buf, buf_used], error];
    }
    fd_seek(fd, offset, whence) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u8 = new Uint8Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u64 = new BigUint64Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 24);
      Atomics.store(func_sig_view_u32, 1, fd);
      Atomics.store(func_sig_view_u64, 1, offset);
      Atomics.store(func_sig_view_u8, 16, whence);
      if (!this.call_fd_func(fd)) {
        this.release_fd(fd);
        return [void 0, ERRNO_BADF];
      }
      const error = this.get_error(fd);
      if (error === ERRNO_BADF) {
        this.release_fd(fd);
        return [void 0, error];
      }
      const new_offset = Atomics.load(func_sig_view_u64, 0);
      this.release_fd(fd);
      return [new_offset, error];
    }
    fd_sync(fd) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 25);
      Atomics.store(func_sig_view_u32, 1, fd);
      if (!this.call_fd_func(fd)) {
        this.release_fd(fd);
        return ERRNO_BADF;
      }
      const error = this.get_error(fd);
      this.release_fd(fd);
      return error;
    }
    fd_tell(fd) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u64 = new BigUint64Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 26);
      Atomics.store(func_sig_view_u32, 1, fd);
      if (!this.call_fd_func(fd)) {
        this.release_fd(fd);
        return [void 0, ERRNO_BADF];
      }
      const error = this.get_error(fd);
      if (error === ERRNO_BADF) {
        this.release_fd(fd);
        return [void 0, error];
      }
      const offset = Atomics.load(func_sig_view_u64, 0);
      this.release_fd(fd);
      return [offset, error];
    }
    fd_write(fd, write_data) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 27);
      Atomics.store(func_sig_view_u32, 1, fd);
      const [ptr, len] = this.allocator.block_write(write_data, this.fd_func_sig, fd * fd_func_sig_u32_size + 2);
      if (!this.call_fd_func(fd)) {
        this.allocator.free(ptr, len);
        this.release_fd(fd);
        return [void 0, ERRNO_BADF];
      }
      const error = this.get_error(fd);
      if (error === ERRNO_BADF) {
        this.release_fd(fd);
        return [void 0, error];
      }
      const nwritten = Atomics.load(func_sig_view_u32, 0);
      this.release_fd(fd);
      return [nwritten, error];
    }
    path_create_directory(fd, path) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 28);
      Atomics.store(func_sig_view_u32, 1, fd);
      const [ptr, len] = this.allocator.block_write(path, this.fd_func_sig, fd * fd_func_sig_u32_size + 2);
      if (!this.call_fd_func(fd)) {
        this.allocator.free(ptr, len);
        this.release_fd(fd);
        return ERRNO_BADF;
      }
      const error = this.get_error(fd);
      this.release_fd(fd);
      return error;
    }
    path_filestat_get(fd, flags, path) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u8 = new Uint8Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u64 = new BigUint64Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 29);
      Atomics.store(func_sig_view_u32, 1, fd);
      Atomics.store(func_sig_view_u32, 2, flags);
      const [ptr, len] = this.allocator.block_write(path, this.fd_func_sig, fd * fd_func_sig_u32_size + 3);
      if (!this.call_fd_func(fd)) {
        this.allocator.free(ptr, len);
        this.release_fd(fd);
        return [void 0, ERRNO_BADF];
      }
      const error = this.get_error(fd);
      if (error !== ERRNO_SUCCESS) {
        this.release_fd(fd);
        return [void 0, error];
      }
      const fs_dev = Atomics.load(func_sig_view_u64, 0);
      const fs_ino = Atomics.load(func_sig_view_u64, 1);
      const fs_filetype = Atomics.load(func_sig_view_u8, 16);
      const fs_nlink = Atomics.load(func_sig_view_u64, 3);
      const fs_size = Atomics.load(func_sig_view_u64, 4);
      const fs_atim = Atomics.load(func_sig_view_u64, 5);
      const fs_mtim = Atomics.load(func_sig_view_u64, 6);
      const fs_ctim = Atomics.load(func_sig_view_u64, 7);
      this.release_fd(fd);
      const file_stat = gen_wasi_filestat(fs_dev, fs_ino, fs_filetype, fs_nlink, fs_size, fs_atim, fs_mtim, fs_ctim);
      return [file_stat, error];
    }
    path_filestat_set_times(fd, flags, path, st_atim, st_mtim, fst_flags) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u16 = new Uint16Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u64 = new BigUint64Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 30);
      Atomics.store(func_sig_view_u32, 1, fd);
      Atomics.store(func_sig_view_u32, 2, flags);
      const [ptr, len] = this.allocator.block_write(path, this.fd_func_sig, fd * fd_func_sig_u32_size + 3);
      Atomics.store(func_sig_view_u64, 3, st_atim);
      Atomics.store(func_sig_view_u64, 4, st_mtim);
      Atomics.store(func_sig_view_u16, 12, fst_flags);
      if (!this.call_fd_func(fd)) {
        this.allocator.free(ptr, len);
        this.release_fd(fd);
        return ERRNO_BADF;
      }
      const error = this.get_error(fd);
      this.release_fd(fd);
      return error;
    }
    path_link(old_fd, old_flags, old_path, new_fd, new_path) {
      this.lock_double_fd(old_fd, new_fd);
      const bytes_offset = old_fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 31);
      Atomics.store(func_sig_view_u32, 1, old_fd);
      Atomics.store(func_sig_view_u32, 2, old_flags);
      const [ptr1, len1] = this.allocator.block_write(old_path, this.fd_func_sig, old_fd * fd_func_sig_u32_size + 3);
      Atomics.store(func_sig_view_u32, 5, new_fd);
      const [ptr2, len2] = this.allocator.block_write(new_path, this.fd_func_sig, old_fd * fd_func_sig_u32_size + 6);
      if (!this.call_fd_func(old_fd)) {
        this.allocator.free(ptr1, len1);
        this.allocator.free(ptr2, len2);
        this.release_double_fd(old_fd, new_fd);
        return ERRNO_BADF;
      }
      const error = this.get_error(old_fd);
      this.release_double_fd(old_fd, new_fd);
      return error;
    }
    path_open(fd, dirflags, path, oflags, fs_rights_base, fs_rights_inheriting, fs_flags) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u16 = new Uint16Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      const func_sig_view_u64 = new BigUint64Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 32);
      Atomics.store(func_sig_view_u32, 1, fd);
      Atomics.store(func_sig_view_u32, 2, dirflags);
      const [ptr, len] = this.allocator.block_write(path, this.fd_func_sig, fd * fd_func_sig_u32_size + 3);
      Atomics.store(func_sig_view_u32, 5, oflags);
      Atomics.store(func_sig_view_u64, 3, fs_rights_base);
      Atomics.store(func_sig_view_u64, 4, fs_rights_inheriting);
      Atomics.store(func_sig_view_u16, 20, fs_flags);
      if (!this.call_fd_func(fd)) {
        this.allocator.free(ptr, len);
        this.release_fd(fd);
        return [void 0, ERRNO_BADF];
      }
      const error = this.get_error(fd);
      if (error === ERRNO_SUCCESS) {
        const new_fd = Atomics.load(func_sig_view_u32, 0);
        this.release_fd(fd);
        return [new_fd, error];
      }
      this.release_fd(fd);
      return [void 0, error];
    }
    path_readlink(fd, path, buf_len) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 33);
      Atomics.store(func_sig_view_u32, 1, fd);
      const [ptr, len] = this.allocator.block_write(path, this.fd_func_sig, fd * fd_func_sig_u32_size + 2);
      Atomics.store(func_sig_view_u32, 4, buf_len);
      if (!this.call_fd_func(fd)) {
        this.allocator.free(ptr, len);
        this.release_fd(fd);
        return [void 0, ERRNO_BADF];
      }
      const error = this.get_error(fd);
      const nread = Atomics.load(func_sig_view_u32, 0);
      const ret_path_ptr = Atomics.load(func_sig_view_u32, 1);
      const ret_path_len = Atomics.load(func_sig_view_u32, 2);
      this.release_fd(fd);
      if (error !== ERRNO_SUCCESS && error !== ERRNO_NAMETOOLONG) {
        this.allocator.free(ret_path_ptr, ret_path_len);
        return [void 0, error];
      }
      const ret_path = new Uint8Array(this.allocator.get_memory(ret_path_ptr, ret_path_len));
      const ret_path_slice = ret_path.slice(0, nread);
      return [ret_path_slice, error];
    }
    path_remove_directory(fd, path) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 34);
      Atomics.store(func_sig_view_u32, 1, fd);
      const [ptr, len] = this.allocator.block_write(path, this.fd_func_sig, fd * fd_func_sig_u32_size + 2);
      if (!this.call_fd_func(fd)) {
        this.allocator.free(ptr, len);
        this.release_fd(fd);
        return ERRNO_BADF;
      }
      const error = this.get_error(fd);
      this.release_fd(fd);
      return error;
    }
    path_rename(old_fd, old_path, new_fd, new_path) {
      this.lock_double_fd(old_fd, new_fd);
      const bytes_offset = old_fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 35);
      Atomics.store(func_sig_view_u32, 1, old_fd);
      const [ptr1, len1] = this.allocator.block_write(old_path, this.fd_func_sig, old_fd * fd_func_sig_u32_size + 2);
      Atomics.store(func_sig_view_u32, 4, new_fd);
      const [ptr2, len2] = this.allocator.block_write(new_path, this.fd_func_sig, old_fd * fd_func_sig_u32_size + 5);
      if (!this.call_fd_func(old_fd)) {
        this.allocator.free(ptr1, len1);
        this.allocator.free(ptr2, len2);
        this.release_double_fd(old_fd, new_fd);
        return ERRNO_BADF;
      }
      const error = this.get_error(old_fd);
      this.release_double_fd(old_fd, new_fd);
      return error;
    }
    path_symlink(old_path, fd, new_path) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 36);
      const [ptr1, len1] = this.allocator.block_write(old_path, this.fd_func_sig, fd * fd_func_sig_u32_size + 1);
      Atomics.store(func_sig_view_u32, 3, fd);
      const [ptr2, len2] = this.allocator.block_write(new_path, this.fd_func_sig, fd * fd_func_sig_u32_size + 4);
      if (!this.call_fd_func(fd)) {
        this.allocator.free(ptr1, len1);
        this.allocator.free(ptr2, len2);
        this.release_fd(fd);
        return ERRNO_BADF;
      }
      const error = this.get_error(fd);
      this.release_fd(fd);
      return error;
    }
    path_unlink_file(fd, path) {
      this.lock_fd(fd);
      const bytes_offset = fd * fd_func_sig_bytes;
      const func_sig_view_u32 = new Uint32Array(this.fd_func_sig, bytes_offset);
      Atomics.store(func_sig_view_u32, 0, 37);
      Atomics.store(func_sig_view_u32, 1, fd);
      const [ptr, len] = this.allocator.block_write(path, this.fd_func_sig, fd * fd_func_sig_u32_size + 2);
      if (!this.call_fd_func(fd)) {
        this.allocator.free(ptr, len);
        this.release_fd(fd);
        return ERRNO_BADF;
      }
      const error = this.get_error(fd);
      this.release_fd(fd);
      return error;
    }
  };
  var deserialize = (serializedError) => {
    const error = new Error(serializedError.message);
    error.name = serializedError.name;
    error.stack = serializedError.stack?.replace(/.wasm:/g, ".wasm\n");
    error.cause = serializedError.cause;
    return error;
  };
  var WorkerBackgroundRef = class _WorkerBackgroundRef {
    allocator;
    lock;
    signature_input;
    constructor(allocator, lock, signature_input) {
      this.allocator = allocator;
      this.lock = lock;
      this.signature_input = signature_input;
    }
    block_lock_base_func() {
      const view = new Int32Array(this.lock);
      while (true) {
        const lock = Atomics.wait(view, 0, 1);
        if (lock === "timed-out") {
          throw new Error("timed-out lock");
        }
        const old = Atomics.compareExchange(view, 0, 0, 1);
        if (old === 0) {
          return;
        }
      }
    }
    async async_lock_base_func() {
      const view = new Int32Array(this.lock);
      while (true) {
        const { value } = Atomics.waitAsync(view, 0, 1);
        if (await value === "timed-out") {
          throw new Error("timed-out lock");
        }
        const old = Atomics.compareExchange(view, 0, 0, 1);
        if (old === 0) {
          return;
        }
      }
    }
    call_base_func() {
      const view = new Int32Array(this.lock);
      Atomics.store(view, 2, 1);
      Atomics.store(view, 1, 0);
      Atomics.notify(view, 1, 1);
    }
    block_wait_base_func() {
      const view = new Int32Array(this.lock);
      const lock = Atomics.wait(view, 2, 1);
      if (lock === "timed-out") {
        throw new Error("timed-out lock");
      }
    }
    async async_wait_base_func() {
      const view = new Int32Array(this.lock);
      const { value } = Atomics.waitAsync(view, 2, 1);
      if (await value === "timed-out") {
        throw new Error("timed-out lock");
      }
    }
    release_base_func() {
      const view = new Int32Array(this.lock);
      Atomics.store(view, 0, 0);
      Atomics.notify(view, 0, 1);
    }
    new_worker(url2, options, post_obj) {
      console.log("new_worker", url2, options, post_obj);
      this.block_lock_base_func();
      const view = new Int32Array(this.signature_input);
      Atomics.store(view, 0, 1);
      const url_buffer = new TextEncoder().encode(url2);
      this.allocator.block_write(url_buffer, this.signature_input, 1);
      Atomics.store(view, 3, options?.type === "module" ? 1 : 0);
      const obj_json = JSON.stringify(post_obj);
      const obj_buffer = new TextEncoder().encode(obj_json);
      this.allocator.block_write(obj_buffer, this.signature_input, 4);
      this.call_base_func();
      this.block_wait_base_func();
      const id = Atomics.load(view, 0);
      this.release_base_func();
      return new WorkerRef(id);
    }
    async async_start_on_thread(url2, options, post_obj) {
      await this.async_lock_base_func();
      const view = new Int32Array(this.signature_input);
      Atomics.store(view, 0, 2);
      const url_buffer = new TextEncoder().encode(url2);
      await this.allocator.async_write(url_buffer, this.signature_input, 1);
      Atomics.store(view, 3, options?.type === "module" ? 1 : 0);
      const obj_json = JSON.stringify(post_obj);
      const obj_buffer = new TextEncoder().encode(obj_json);
      await this.allocator.async_write(obj_buffer, this.signature_input, 4);
      this.call_base_func();
      await this.async_wait_base_func();
      this.release_base_func();
    }
    block_start_on_thread(url2, options, post_obj) {
      this.block_lock_base_func();
      const view = new Int32Array(this.signature_input);
      Atomics.store(view, 0, 2);
      const url_buffer = new TextEncoder().encode(url2);
      this.allocator.block_write(url_buffer, this.signature_input, 1);
      Atomics.store(view, 3, options?.type === "module" ? 1 : 0);
      const obj_json = JSON.stringify(post_obj);
      const obj_buffer = new TextEncoder().encode(obj_json);
      this.allocator.block_write(obj_buffer, this.signature_input, 4);
      this.call_base_func();
      this.block_wait_base_func();
      this.release_base_func();
    }
    static init_self(sl) {
      return new _WorkerBackgroundRef(AllocatorUseArrayBuffer.init_self(sl.allocator), sl.lock, sl.signature_input);
    }
    done_notify(code) {
      const notify_view = new Int32Array(this.lock, 12);
      const old = Atomics.compareExchange(notify_view, 0, 0, 2);
      if (old !== 0) {
        console.error("what happened?");
        return;
      }
      Atomics.store(notify_view, 1, code);
      const num = Atomics.notify(notify_view, 0);
      if (num === 0) {
        Atomics.store(notify_view, 0, 0);
      }
    }
    async async_wait_done_or_error() {
      const notify_view = new Int32Array(this.lock, 12);
      Atomics.store(notify_view, 0, 0);
      let value;
      const { value: _value } = Atomics.waitAsync(notify_view, 0, 0);
      if (_value instanceof Promise) {
        value = await _value;
      } else {
        value = _value;
      }
      if (value === "timed-out") {
        throw new Error("timed-out");
      }
      const code = Atomics.load(notify_view, 0);
      if (code === 3) {
        const old2 = Atomics.compareExchange(notify_view, 0, 3, 0);
        if (old2 !== 3) {
          console.error("what happened?");
        }
        return 0;
      }
      if (code === 2) {
        const old2 = Atomics.compareExchange(notify_view, 0, 2, 0);
        const code2 = Atomics.load(notify_view, 1);
        if (old2 !== 2) {
          console.error("what happened?");
        }
        return code2;
      }
      if (code !== 1) {
        throw new Error("unknown code");
      }
      const ptr = Atomics.load(notify_view, 1);
      const size = Atomics.load(notify_view, 2);
      const error_buffer = this.allocator.get_memory(ptr, size);
      const error_txt = new TextDecoder().decode(error_buffer);
      const error_serialized = JSON.parse(error_txt);
      const error = deserialize(error_serialized);
      const old = Atomics.compareExchange(notify_view, 0, 1, 0);
      if (old !== 1) {
        console.error("what happened?");
      }
      throw error;
    }
    block_wait_done_or_error() {
      const notify_view = new Int32Array(this.lock, 12);
      Atomics.store(notify_view, 0, 0);
      const value = Atomics.wait(notify_view, 0, 0);
      if (value === "timed-out") {
        throw new Error("timed-out");
      }
      const code = Atomics.load(notify_view, 0);
      if (code === 3) {
        const old2 = Atomics.compareExchange(notify_view, 0, 3, 0);
        if (old2 !== 3) {
          console.error("what happened?");
        }
        return 0;
      }
      if (code === 2) {
        const old2 = Atomics.compareExchange(notify_view, 0, 2, 0);
        const code2 = Atomics.load(notify_view, 1);
        if (old2 !== 2) {
          console.error("what happened?");
        }
        return code2;
      }
      if (code !== 1) {
        throw new Error("unknown code");
      }
      const ptr = Atomics.load(notify_view, 1);
      const size = Atomics.load(notify_view, 2);
      const error_buffer = this.allocator.get_memory(ptr, size);
      const error_txt = new TextDecoder().decode(error_buffer);
      const error_serialized = JSON.parse(error_txt);
      const error = deserialize(error_serialized);
      const old = Atomics.compareExchange(notify_view, 0, 1, 0);
      if (old !== 1) {
        console.error("what happened?");
      }
      throw error;
    }
  };
  var WorkerRef = class {
    id;
    constructor(id) {
      this.id = id;
    }
    get_id() {
      return this.id;
    }
  };
  var url = () => {
    const code = 'let worker_background;class AllocatorUseArrayBuffer{share_arrays_memory;constructor(r=new SharedArrayBuffer(0xa00000)){this.share_arrays_memory=r;let e=new Int32Array(this.share_arrays_memory);Atomics.store(e,0,0),Atomics.store(e,1,0),Atomics.store(e,2,12)}static init_self(r){return new AllocatorUseArrayBuffer(r.share_arrays_memory)}async async_write(r,e,t){let o=new Int32Array(this.share_arrays_memory);for(;;){let{value:s}=Atomics.waitAsync(o,0,1);if("timed-out"===(s instanceof Promise?await s:s))throw Error("timed-out lock");if(0!==Atomics.compareExchange(o,0,0,1))continue;let i=this.write_inner(r,e,t);return Atomics.store(o,0,0),Atomics.notify(o,0,1),i}}block_write(r,e,t){for(;;){let o=new Int32Array(this.share_arrays_memory);if("timed-out"===Atomics.wait(o,0,1))throw Error("timed-out lock");if(0!==Atomics.compareExchange(o,0,0,1))continue;let s=this.write_inner(r,e,t);return Atomics.store(o,0,0),Atomics.notify(o,0,1),s}}write_inner(r,e,t){let o,s,i=new Int32Array(this.share_arrays_memory),a=new Uint8Array(this.share_arrays_memory);o=0===Atomics.add(i,1,1)?Atomics.store(i,2,12):Atomics.load(i,2);let n=this.share_arrays_memory.byteLength,c=r.byteLength,l=o+c;if(n<l)throw Error("size is bigger than memory. \\nTODO! fix memory limit. support big size another way.");if(r instanceof Uint8Array)s=r;else if(r instanceof Uint32Array){let e=new ArrayBuffer(r.byteLength);new Uint32Array(e).set(r),s=new Uint8Array(e)}a.set(new Uint8Array(s),o),Atomics.store(i,2,l);let m=new Int32Array(e);return Atomics.store(m,t,o),Atomics.store(m,t+1,c),[o,c]}free(r,e){Atomics.sub(new Int32Array(this.share_arrays_memory),1,1)}get_memory(r,e){let t=new ArrayBuffer(e);return new Uint8Array(t).set(new Uint8Array(this.share_arrays_memory).slice(r,r+e)),t}use_defined_memory(r,e,t){new Uint8Array(this.share_arrays_memory).set(new Uint8Array(t).slice(0,e),r)}get_object(){return{share_arrays_memory:this.share_arrays_memory}}}let serialize=r=>({message:r.message,name:r.name,stack:r.stack,cause:r.cause}),WorkerBackground=class r{override_object;allocator;lock;signature_input;workers=[void 0];start_worker;listen_holder;constructor(r,e,t,o){this.override_object=r,this.lock=e??new SharedArrayBuffer(24),this.allocator=t??new AllocatorUseArrayBuffer(new SharedArrayBuffer(10240)),this.signature_input=o??new SharedArrayBuffer(24),this.listen_holder=this.listen()}static init_self(e,t){return new r(e,t.lock,AllocatorUseArrayBuffer.init_self(t.allocator),t.signature_input)}assign_worker_id(){for(let r=1;r<this.workers.length;r++)if(void 0===this.workers[r])return r;return this.workers.push(void 0),this.workers.length-1}ref(){return{allocator:this.allocator.get_object(),lock:this.lock,signature_input:this.signature_input}}async listen(){let r=new Int32Array(this.lock);Atomics.store(r,0,0),Atomics.store(r,1,1);let e=new Int32Array(this.signature_input);for(;;){let{value:t}=Atomics.waitAsync(r,1,1);if(await t==="timed-out")throw Error("timed-out");let o=()=>{let r=Atomics.load(e,1),t=Atomics.load(e,2),o=this.allocator.get_memory(r,t);return this.allocator.free(r,t),new Worker(new TextDecoder().decode(o),{type:1===Atomics.load(e,3)?"module":"classic"})},s=()=>{let r=Atomics.load(e,4),t=Atomics.load(e,5),o=this.allocator.get_memory(r,t);return this.allocator.free(r,t),JSON.parse(new TextDecoder().decode(o))};switch(Atomics.load(e,0)){case 1:{let r=o(),t=s(),i=this.assign_worker_id();console.debug("new worker "+i),this.workers[i]=r;let{promise:a,resolve:n}=Promise.withResolvers();r.onmessage=async r=>{let{msg:e}=r.data;if("ready"===e&&n(),"done"===e&&(this.workers[i].terminate(),this.workers[i]=void 0,console.debug(`worker ${i} done so terminate`)),"error"===e||"exit"===e){this.workers[i].terminate(),this.workers[i]=void 0;let t=0;for(let r of this.workers)void 0!==r&&(r.terminate(),"error"===e?console.warn("wasi throw error but child process exists, terminate "+t):console.debug("wasi exit but child process exists, terminate "+t)),t++;void 0!==this.start_worker&&(this.start_worker.terminate(),"error"===e?console.warn("wasi throw error but wasi exists, terminate wasi"):console.debug("wasi exit but wasi exists, terminate wasi")),this.workers=[void 0],this.start_worker=void 0;let o=new Int32Array(this.lock,12);if("error"===e){let e=r.data.error,t=serialize(e),[s,i]=await this.allocator.async_write(new TextEncoder().encode(JSON.stringify(t)),this.lock,4);if(0!==Atomics.compareExchange(o,0,0,1)){console.error("what happened?"),this.allocator.free(s,i);return}1!==Atomics.notify(o,0)&&(console.error(e),this.allocator.free(s,i),Atomics.store(o,0,0))}else{let e=r.data.code;if(0!==Atomics.compareExchange(o,0,0,2))return void console.error("what happened?");Atomics.store(o,1,e),0===Atomics.notify(o,0)&&Atomics.store(o,0,0)}}},r.postMessage({...this.override_object,...t,worker_id:i,worker_background_ref:this.ref()}),await a,Atomics.store(e,0,i);break}case 2:{console.debug("start worker create"),this.start_worker=o();let r=s();this.start_worker.onmessage=async r=>{let{msg:e}=r.data;if("done"===e){let r=0;for(let e of this.workers)void 0!==e&&(e.terminate(),console.warn("wasi done but worker exists, terminate "+r)),r++;this.start_worker.terminate(),this.start_worker=void 0;let e=new Int32Array(this.lock,12);Atomics.store(e,0,3),0===Atomics.notify(e,0)&&Atomics.store(e,0,0),console.debug("start worker done so terminate")}if("error"===e||"exit"===e){let t=0;for(let r of this.workers)void 0!==r&&(r.terminate(),"error"===e?console.warn("wasi throw error but worker exists, terminate "+t):console.debug("wasi exit but worker exists, terminate "+t)),t++;void 0!==this.start_worker&&(this.start_worker.terminate(),"error"===e?console.warn("wasi throw error but wasi exists, terminate start worker"):console.debug("wasi exit but wasi exists, terminate start worker")),this.workers=[void 0],this.start_worker=void 0;let o=new Int32Array(this.lock,12);if("error"===e){let e=r.data.error,t=serialize(e),[s,i]=await this.allocator.async_write(new TextEncoder().encode(JSON.stringify(t)),this.lock,4);if(0!==Atomics.compareExchange(o,0,0,1)){console.error("what happened?"),this.allocator.free(s,i);return}if(0===Atomics.notify(o,0))throw this.allocator.free(s,i),Atomics.store(o,0,0),e}else{let e=r.data.code;if(0!==Atomics.compareExchange(o,0,0,2))return void console.error("what happened?");Atomics.store(o,1,e),0===Atomics.notify(o,0)&&Atomics.store(o,0,0)}}},this.start_worker.postMessage({...this.override_object,...r,worker_background_ref:this.ref()})}}Atomics.store(r,1,1),Atomics.store(r,2,0),0===Atomics.notify(r,2,1)&&console.warn("notify failed, waiter is late")}}};globalThis.onmessage=r=>{let{override_object:e,worker_background_ref_object:t}=r.data;worker_background=WorkerBackground.init_self(e,t),postMessage("ready")};';
    const blob = new Blob([code], { type: "application/javascript" });
    const url2 = URL.createObjectURL(blob);
    return url2;
  };
  var WorkerBackgroundRefObjectConstructor = () => {
    return { allocator: { share_arrays_memory: new SharedArrayBuffer(10 * 1024) }, lock: new SharedArrayBuffer(24), signature_input: new SharedArrayBuffer(24) };
  };
  var ThreadSpawner = class _ThreadSpawner {
    share_memory;
    wasi_farm_refs_object;
    worker_url;
    worker_background_ref;
    worker_background_ref_object;
    worker_background_worker;
    worker_background_worker_promise;
    constructor(worker_url, wasi_farm_refs_object, share_memory, MIN_STACK = 16777216, worker_background_ref_object, thread_spawn_wasm, worker_background_worker_url) {
      this.worker_url = worker_url;
      this.wasi_farm_refs_object = wasi_farm_refs_object;
      if (share_memory === void 0) {
        const min_initial_size = 1048576 / 65536;
        const initial_size = MIN_STACK / 65536;
        if (initial_size < min_initial_size) {
          throw new Error(`The stack size must be at least ${min_initial_size} bytes.`);
        }
        const max_memory = 1073741824 / 65536;
        this.share_memory = { memory: new WebAssembly.Memory({ initial: initial_size, maximum: max_memory, shared: true }) };
      } else {
        this.share_memory = share_memory;
      }
      if (worker_background_ref_object === void 0) {
        let worker_background_worker_url__;
        if (worker_background_worker_url) {
          worker_background_worker_url__ = worker_background_worker_url;
        } else {
          worker_background_worker_url__ = url();
        }
        this.worker_background_worker = new Worker(worker_background_worker_url__, { type: "module" });
        if (!worker_background_worker_url) {
          URL.revokeObjectURL(worker_background_worker_url__);
        }
        const { promise, resolve } = Promise.withResolvers();
        this.worker_background_worker_promise = promise;
        this.worker_background_worker.onmessage = () => {
          this.worker_background_worker_promise = void 0;
          resolve();
        };
        this.worker_background_ref_object = WorkerBackgroundRefObjectConstructor();
        this.worker_background_ref = WorkerBackgroundRef.init_self(this.worker_background_ref_object);
        this.worker_background_worker.postMessage({ override_object: { sl_object: this.get_object(), thread_spawn_wasm }, worker_background_ref_object: structuredClone(this.worker_background_ref_object) });
      } else {
        this.worker_background_ref_object = worker_background_ref_object;
        this.worker_background_ref = WorkerBackgroundRef.init_self(this.worker_background_ref_object);
      }
    }
    async wait_worker_background_worker() {
      if (this.worker_background_worker_promise) {
        await this.worker_background_worker_promise;
        return;
      }
      return;
    }
    check_worker_background_worker() {
      if (this.worker_background_worker_promise) {
        throw new Error("worker_background_worker is not ready.");
      }
    }
    thread_spawn(start_arg, args, env, fd_map) {
      const worker = this.worker_background_ref.new_worker(this.worker_url, { type: "module" }, { this_is_thread_spawn: true, start_arg, args, env, fd_map });
      const thread_id = worker.get_id();
      return thread_id;
    }
    async async_start_on_thread(args, env, fd_map) {
      if (!self.Worker.toString().includes("[native code]")) {
        if (self.Worker.toString().includes("function")) {
          console.warn("SubWorker(new Worker on Worker) is polyfilled maybe.");
        } else {
          throw new Error("SubWorker(new Worker on Worker) is not supported.");
        }
      }
      await this.worker_background_ref.async_start_on_thread(this.worker_url, { type: "module" }, { this_is_thread_spawn: true, this_is_start: true, args, env, fd_map });
    }
    block_start_on_thread(args, env, fd_map) {
      if (!self.Worker.toString().includes("[native code]")) {
        if (self.Worker.toString().includes("function")) {
          console.warn("SubWorker(new Worker on Worker) is polyfilled maybe.");
        } else {
          throw new Error("SubWorker(new Worker on Worker) is not supported.");
        }
      }
      this.worker_background_ref.block_start_on_thread(this.worker_url, { type: "module" }, { this_is_thread_spawn: true, this_is_start: true, args, env, fd_map });
    }
    static init_self(sl) {
      const thread_spawner = new _ThreadSpawner(sl.worker_url, sl.wasi_farm_refs_object, sl.share_memory, void 0, sl.worker_background_ref_object);
      return thread_spawner;
    }
    static init_self_with_worker_background_ref(sl, worker_background_ref_object) {
      const thread_spawner = new _ThreadSpawner(sl.worker_url, sl.wasi_farm_refs_object, sl.share_memory, void 0, worker_background_ref_object);
      return thread_spawner;
    }
    get_share_memory() {
      return this.share_memory;
    }
    get_object() {
      return { share_memory: this.share_memory, wasi_farm_refs_object: this.wasi_farm_refs_object, worker_url: this.worker_url, worker_background_ref_object: this.worker_background_ref_object };
    }
    done_notify(code) {
      this.worker_background_ref.done_notify(code);
    }
    async async_wait_done_or_error() {
      if (this.worker_background_worker === void 0) {
        throw new Error("worker_background_worker is undefined.");
      }
      return await this.worker_background_ref.async_wait_done_or_error();
    }
    block_wait_done_or_error() {
      if (this.worker_background_worker === void 0) {
        throw new Error("worker_background_worker is undefined.");
      }
      return this.worker_background_ref.block_wait_done_or_error();
    }
  };
  var thread_spawn_on_worker = async (msg, instantiate = WebAssembly.instantiate.bind(WebAssembly)) => {
    if (msg.this_is_thread_spawn) {
      const { sl_object, fd_map, worker_background_ref, thread_spawn_wasm, args, env } = msg;
      const override_fd_map = new Array(sl_object.wasi_farm_refs_object.length);
      for (const fd_and_wasi_ref_n of fd_map) {
        if (fd_and_wasi_ref_n == void 0) {
          continue;
        }
        const [fd, wasi_ref_n] = fd_and_wasi_ref_n;
        if (override_fd_map[wasi_ref_n] === void 0) {
          override_fd_map[wasi_ref_n] = [];
        }
        override_fd_map[wasi_ref_n].push(fd);
      }
      const thread_spawner = ThreadSpawner.init_self_with_worker_background_ref(sl_object, worker_background_ref);
      if (msg.this_is_start) {
        const wasi2 = new WASIFarmAnimal(sl_object.wasi_farm_refs_object, args, env, { can_thread_spawn: true, thread_spawn_worker_url: sl_object.worker_url, hand_override_fd_map: fd_map }, override_fd_map, thread_spawner);
        const inst2 = await instantiate(thread_spawn_wasm, { env: { ...wasi2.get_share_memory() }, wasi: wasi2.wasiThreadImport, wasi_snapshot_preview1: wasi2.wasiImport });
        try {
          wasi2.start_only(inst2);
        } catch (e) {
          check_error(e, "main");
          return wasi2;
        }
        globalThis.postMessage({ msg: "done" });
        return wasi2;
      }
      const { worker_id: thread_id, start_arg } = msg;
      console.debug(`thread_spawn worker ${thread_id} start`);
      const wasi = new WASIFarmAnimal(sl_object.wasi_farm_refs_object, args, env, { can_thread_spawn: true, thread_spawn_worker_url: sl_object.worker_url, hand_override_fd_map: fd_map }, override_fd_map, thread_spawner);
      const inst = await instantiate(thread_spawn_wasm, { env: { ...wasi.get_share_memory() }, wasi: wasi.wasiThreadImport, wasi_snapshot_preview1: wasi.wasiImport });
      globalThis.postMessage({ msg: "ready" });
      try {
        wasi.wasi_thread_start(inst, thread_id, start_arg);
      } catch (e) {
        check_error(e, thread_id);
        return wasi;
      }
      globalThis.postMessage({ msg: "done" });
      return wasi;
    }
  };
  function check_error(e, thread_id) {
    let e_alt = void 0;
    if (e instanceof WASIProcExit) {
      globalThis.postMessage({ msg: "exit", code: e.code });
      return;
    }
    try {
      structuredClone(e);
    } catch (error) {
      if (error.name === "DataCloneError") {
        e_alt = new Error(`An error occurred on the thread ${thread_id}, but it cannot be cloned.
                Since error propagation does not work properly with this,
                stopping cannot be performed.
                Therefore, I will insert this error instead.
                The error currently confirmed occurs in Firefox,
                after executing with invoke on webworker and reaching an unreachable statement.
                `);
        e_alt.name = "EncounteredUncloneableError";
        e_alt.stack = e.stack;
      }
    }
    if (e_alt === void 0) {
      e_alt = e;
    }
    globalThis.postMessage({ msg: "error", error: e_alt });
  }
  var WASIFarmAnimal = class {
    args;
    env;
    wasi_farm_refs;
    id_in_wasi_farm_ref;
    inst;
    wasiImport;
    wasiThreadImport;
    can_array_buffer;
    can_thread_spawn;
    thread_spawner;
    async wait_worker_background_worker() {
      await this.thread_spawner?.wait_worker_background_worker();
    }
    check_worker_background_worker() {
      this.thread_spawner?.check_worker_background_worker();
    }
    fd_map = [];
    get_fd_and_wasi_ref(fd) {
      const mapped_fd_and_wasi_ref_n = this.fd_map[fd];
      if (!mapped_fd_and_wasi_ref_n) {
        return [void 0, void 0];
      }
      const [mapped_fd, wasi_ref_n] = mapped_fd_and_wasi_ref_n;
      return [mapped_fd, this.wasi_farm_refs[wasi_ref_n]];
    }
    get_fd_and_wasi_ref_n(fd) {
      const mapped_fd_and_wasi_ref_n = this.fd_map[fd];
      if (!mapped_fd_and_wasi_ref_n) {
        return [void 0, void 0];
      }
      const [mapped_fd, wasi_ref_n] = mapped_fd_and_wasi_ref_n;
      return [mapped_fd, wasi_ref_n];
    }
    start(instance) {
      this.inst = instance;
      try {
        instance.exports._start();
        if (this.can_thread_spawn) {
          if (!this.thread_spawner) {
            throw new Error("thread_spawner is not defined");
          }
          this.thread_spawner.done_notify(0);
        }
        return 0;
      } catch (e) {
        if (e instanceof WASIProcExit) {
          if (this.can_thread_spawn) {
            this.thread_spawner.done_notify(e.code);
          }
          return e.code;
        }
        throw e;
      }
    }
    start_only(instance) {
      this.inst = instance;
      instance.exports._start();
    }
    async async_start_on_thread() {
      if (!this.can_thread_spawn || !this.thread_spawner) {
        throw new Error("thread_spawn is not supported");
      }
      await this.wait_worker_background_worker();
      if (this.inst) {
        throw new Error("what happened?");
      }
      const memories = this.thread_spawner.get_share_memory();
      for (const share_memory in memories) {
        const view = new Uint8Array(memories[share_memory].buffer);
        view.fill(0);
      }
      const code_promise = this.thread_spawner.async_wait_done_or_error();
      await this.thread_spawner.async_start_on_thread(this.args, this.env, this.fd_map);
      const code = await code_promise;
      return code;
    }
    block_start_on_thread() {
      if (!this.can_thread_spawn || !this.thread_spawner) {
        throw new Error("thread_spawn is not supported");
      }
      console.log("block_start_on_thread");
      this.check_worker_background_worker();
      console.log("block_start_on_thread");
      if (this.inst) {
        throw new Error("what happened?");
      }
      const memories = this.thread_spawner.get_share_memory();
      for (const share_memory in memories) {
        const view = new Uint8Array(memories[share_memory].buffer);
        view.fill(0);
      }
      console.log("block_start_on_thread: start");
      this.thread_spawner.block_start_on_thread(this.args, this.env, this.fd_map);
      console.log("block_start_on_thread: wait");
      const code = this.thread_spawner.block_wait_done_or_error();
      console.log("block_start_on_thread: done");
      return code;
    }
    wasi_thread_start(instance, thread_id, start_arg) {
      this.inst = instance;
      instance.exports.wasi_thread_start(thread_id, start_arg);
    }
    initialize(instance) {
      this.inst = instance;
      if (instance.exports._initialize) {
        instance.exports._initialize();
      }
    }
    mapping_fds(wasi_farm_refs, override_fd_maps) {
      this.fd_map = [void 0, void 0, void 0];
      for (let i = 0; i < wasi_farm_refs.length; i++) {
        const wasi_farm_ref = wasi_farm_refs[i];
        const override_fd_map = override_fd_maps ? override_fd_maps[i] : wasi_farm_ref.default_fds;
        const stdin = wasi_farm_ref.get_stdin();
        const stdout = wasi_farm_ref.get_stdout();
        const stderr = wasi_farm_ref.get_stderr();
        if (stdin !== void 0) {
          if (this.fd_map[0] === void 0) {
            if (override_fd_map.includes(stdin)) {
              this.fd_map[0] = [stdin, i];
            }
          }
        }
        if (stdout !== void 0) {
          if (this.fd_map[1] === void 0) {
            if (override_fd_map.includes(stdout)) {
              this.fd_map[1] = [stdout, i];
            }
          }
        }
        if (stderr !== void 0) {
          if (this.fd_map[2] === void 0) {
            if (override_fd_map.includes(stderr)) {
              this.fd_map[2] = [stderr, i];
            }
          }
        }
        for (const j of override_fd_map) {
          if (j === stdin || j === stdout || j === stderr) {
            continue;
          }
          this.map_new_fd(j, i);
        }
        wasi_farm_ref.set_park_fds_map(override_fd_map);
      }
      if (this.fd_map[0] === void 0) {
        throw new Error("stdin is not found");
      }
      if (this.fd_map[1] === void 0) {
        throw new Error("stdout is not found");
      }
      if (this.fd_map[2] === void 0) {
        throw new Error("stderr is not found");
      }
    }
    map_new_fd(fd, wasi_ref_n) {
      let n = -1;
      for (let i = 3; i < this.fd_map.length; i++) {
        if (this.fd_map[i] === void 0) {
          n = i;
          break;
        }
      }
      if (n === -1) {
        n = this.fd_map.push(void 0) - 1;
      }
      this.fd_map[n] = [fd, wasi_ref_n];
      return n;
    }
    map_new_fd_and_notify(fd, wasi_ref_n) {
      const n = this.map_new_fd(fd, wasi_ref_n);
      this.wasi_farm_refs[wasi_ref_n].set_park_fds_map([fd]);
      return n;
    }
    map_set_fd_and_notify(fd, wasi_ref_n, index) {
      if (this.fd_map[index] !== void 0) {
        throw new Error("fd is already mapped");
      }
      this.fd_map[index] = [fd, wasi_ref_n];
      this.wasi_farm_refs[wasi_ref_n].set_park_fds_map([fd]);
    }
    check_fds() {
      const rm_fds = [];
      for (let i = 0; i < this.id_in_wasi_farm_ref.length; i++) {
        const id = this.id_in_wasi_farm_ref[i];
        const removed_fds = this.wasi_farm_refs[i].get(id);
        if (removed_fds) {
          for (const fd of removed_fds) {
            rm_fds.push([fd, i]);
          }
        }
      }
      if (rm_fds.length > 0) {
        for (let i = 0; i < this.fd_map.length; i++) {
          const fd_and_wasi_ref_n = this.fd_map[i];
          if (!fd_and_wasi_ref_n) {
            continue;
          }
          const [fd, wasi_ref_n] = fd_and_wasi_ref_n;
          for (const [rm_fd_fd, rm_fd_wasi_ref_n] of rm_fds) {
            if (fd === rm_fd_fd && wasi_ref_n === rm_fd_wasi_ref_n) {
              this.fd_map[i] = void 0;
              break;
            }
          }
        }
      }
    }
    get_share_memory() {
      if (!this.thread_spawner) {
        throw new Error("thread_spawner is not defined");
      }
      return this.thread_spawner.get_share_memory();
    }
    constructor(wasi_farm_refs, args, env, options = {}, override_fd_maps, thread_spawner) {
      let wasi_farm_refs_tmp;
      if (Array.isArray(wasi_farm_refs)) {
        wasi_farm_refs_tmp = wasi_farm_refs;
      } else {
        wasi_farm_refs_tmp = [wasi_farm_refs];
      }
      try {
        new SharedArrayBuffer(4);
        this.can_array_buffer = true;
      } catch (_) {
        this.can_array_buffer = false;
      }
      this.id_in_wasi_farm_ref = [];
      this.wasi_farm_refs = [];
      for (let i = 0; i < wasi_farm_refs_tmp.length; i++) {
        if (this.can_array_buffer) {
          this.wasi_farm_refs.push(WASIFarmRefUseArrayBuffer.init_self(wasi_farm_refs_tmp[i]));
        } else {
          throw new Error("Non SharedArrayBuffer is not supported yet");
        }
        this.id_in_wasi_farm_ref.push(this.wasi_farm_refs[i].set_id());
      }
      if (options.can_thread_spawn) {
        this.can_thread_spawn = options.can_thread_spawn;
        if (thread_spawner) {
          if (!(thread_spawner instanceof ThreadSpawner)) {
            throw new Error("thread_spawner is not ThreadSpawner");
          }
          this.thread_spawner = thread_spawner;
        } else {
          if (options.thread_spawn_worker_url === void 0) {
            throw new Error("thread_spawn_worker_url is not defined");
          }
          if (options.thread_spawn_wasm === void 0) {
            throw new Error("thread_spawn_wasm is not defined");
          }
          this.thread_spawner = new ThreadSpawner(options.thread_spawn_worker_url, wasi_farm_refs_tmp, options.share_memory, void 0, void 0, options.thread_spawn_wasm, options.worker_background_worker_url);
        }
      }
      this.mapping_fds(this.wasi_farm_refs, override_fd_maps);
      if (options.hand_override_fd_map) {
        this.fd_map = options.hand_override_fd_map;
      }
      this.args = args;
      this.env = env;
      const self2 = this;
      this.wasiImport = { args_sizes_get(argc, argv_buf_size) {
        self2.check_fds();
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        buffer.setUint32(argc, self2.args.length, true);
        let buf_size = 0;
        for (const arg of self2.args) {
          buf_size += arg.length + 1;
        }
        buffer.setUint32(argv_buf_size, buf_size, true);
        return 0;
      }, args_get(argv, argv_buf) {
        self2.check_fds();
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        for (let i = 0; i < self2.args.length; i++) {
          buffer.setUint32(argv, argv_buf, true);
          argv += 4;
          const arg = new TextEncoder().encode(self2.args[i]);
          buffer8.set(arg, argv_buf);
          buffer.setUint8(argv_buf + arg.length, 0);
          argv_buf += arg.length + 1;
        }
        return 0;
      }, environ_sizes_get(environ_count, environ_size) {
        self2.check_fds();
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        buffer.setUint32(environ_count, self2.env.length, true);
        let buf_size = 0;
        for (const environ of self2.env) {
          buf_size += environ.length + 1;
        }
        buffer.setUint32(environ_size, buf_size, true);
        return 0;
      }, environ_get(environ, environ_buf) {
        self2.check_fds();
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        for (let i = 0; i < self2.env.length; i++) {
          buffer.setUint32(environ, environ_buf, true);
          environ += 4;
          const e = new TextEncoder().encode(self2.env[i]);
          buffer8.set(e, environ_buf);
          buffer.setUint8(environ_buf + e.length, 0);
          environ_buf += e.length + 1;
        }
        return 0;
      }, clock_res_get(id, res_ptr) {
        self2.check_fds();
        let resolutionValue;
        switch (id) {
          case CLOCKID_MONOTONIC: {
            resolutionValue = 5000n;
            break;
          }
          case CLOCKID_REALTIME: {
            resolutionValue = 1000000n;
            break;
          }
          default:
            return ERRNO_NOSYS;
        }
        const view = new DataView(self2.inst.exports.memory.buffer);
        view.setBigUint64(res_ptr, resolutionValue, true);
        return ERRNO_SUCCESS;
      }, clock_time_get(id, _precision, time) {
        self2.check_fds();
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        if (id === CLOCKID_REALTIME) {
          buffer.setBigUint64(time, BigInt((/* @__PURE__ */ new Date()).getTime()) * 1000000n, true);
        } else if (id === CLOCKID_MONOTONIC) {
          let monotonic_time;
          try {
            monotonic_time = BigInt(Math.round(performance.now() * 1e6));
          } catch (e) {
            monotonic_time = 0n;
          }
          buffer.setBigUint64(time, monotonic_time, true);
        } else {
          buffer.setBigUint64(time, 0n, true);
        }
        return 0;
      }, fd_advise(fd, _offset, _len, _advice) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return ERRNO_BADF;
        }
        return wasi_farm_ref.fd_advise(mapped_fd);
      }, fd_allocate(fd, offset, len) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return ERRNO_BADF;
        }
        return wasi_farm_ref.fd_allocate(mapped_fd, offset, len);
      }, fd_close(fd) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return ERRNO_BADF;
        }
        const ret = wasi_farm_ref.fd_close(mapped_fd);
        self2.check_fds();
        return ret;
      }, fd_datasync(fd) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return ERRNO_BADF;
        }
        return wasi_farm_ref.fd_datasync(mapped_fd);
      }, fd_fdstat_get(fd, fdstat_ptr) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return ERRNO_BADF;
        }
        const [fdstat, ret] = wasi_farm_ref.fd_fdstat_get(mapped_fd);
        if (fdstat) {
          fdstat.write_bytes(new DataView(self2.inst.exports.memory.buffer), fdstat_ptr);
        }
        return ret;
      }, fd_fdstat_set_flags(fd, flags) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return ERRNO_BADF;
        }
        return wasi_farm_ref.fd_fdstat_set_flags(mapped_fd, flags);
      }, fd_fdstat_set_rights(fd, fs_rights_base, fs_rights_inheriting) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return ERRNO_BADF;
        }
        return wasi_farm_ref.fd_fdstat_set_rights(mapped_fd, fs_rights_base, fs_rights_inheriting);
      }, fd_filestat_get(fd, filestat_ptr) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return ERRNO_BADF;
        }
        const [filestat, ret] = wasi_farm_ref.fd_filestat_get(mapped_fd);
        if (filestat) {
          filestat.write_bytes(new DataView(self2.inst.exports.memory.buffer), filestat_ptr);
        }
        return ret;
      }, fd_filestat_set_size(fd, size) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return ERRNO_BADF;
        }
        return wasi_farm_ref.fd_filestat_set_size(mapped_fd, size);
      }, fd_filestat_set_times(fd, atim, mtim, fst_flags) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return ERRNO_BADF;
        }
        return wasi_farm_ref.fd_filestat_set_times(mapped_fd, atim, mtim, fst_flags);
      }, fd_pread(fd, iovs_ptr, iovs_len, offset, nread_ptr) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return ERRNO_BADF;
        }
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        const iovs_view = new Uint32Array(buffer.buffer, iovs_ptr, iovs_len * 2);
        const [nerad_and_read_data, ret] = wasi_farm_ref.fd_pread(mapped_fd, iovs_view, offset);
        if (nerad_and_read_data) {
          const iovecs = Iovec.read_bytes_array(buffer, iovs_ptr, iovs_len);
          const [nread, read_data] = nerad_and_read_data;
          buffer.setUint32(nread_ptr, nread, true);
          let nreaded = 0;
          for (const iovec of iovecs) {
            if (nreaded + iovec.buf_len >= read_data.length) {
              buffer8.set(read_data, iovec.buf);
              break;
            }
            buffer8.set(read_data.slice(nreaded, nreaded + iovec.buf_len), iovec.buf);
            nreaded += iovec.buf_len;
          }
        }
        return ret;
      }, fd_prestat_get(fd, prestat_ptr) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return ERRNO_BADF;
        }
        const [prestat, ret] = wasi_farm_ref.fd_prestat_get(mapped_fd);
        if (prestat) {
          const [tag, name_len] = prestat;
          const buffer = new DataView(self2.inst.exports.memory.buffer);
          buffer.setUint32(prestat_ptr, tag, true);
          buffer.setUint32(prestat_ptr + 4, name_len, true);
        }
        return ret;
      }, fd_prestat_dir_name(fd, path_ptr, path_len) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return [void 0, ERRNO_BADF];
        }
        const [path, ret] = wasi_farm_ref.fd_prestat_dir_name(mapped_fd, path_len);
        if (path) {
          const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
          buffer8.set(path, path_ptr);
        }
        return ret;
      }, fd_pwrite(fd, iovs_ptr, iovs_len, offset, nwritten_ptr) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return ERRNO_BADF;
        }
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        const iovecs = Ciovec.read_bytes_array(buffer, iovs_ptr, iovs_len);
        const data = new Uint8Array(iovecs.reduce((acc, iovec) => acc + iovec.buf_len, 0));
        let nwritten = 0;
        for (const iovec of iovecs) {
          data.set(buffer8.slice(iovec.buf, iovec.buf + iovec.buf_len), nwritten);
          nwritten += iovec.buf_len;
        }
        const [written, ret] = wasi_farm_ref.fd_pwrite(mapped_fd, data, offset);
        if (written) {
          buffer.setUint32(nwritten_ptr, written, true);
        }
        return ret;
      }, fd_read(fd, iovs_ptr, iovs_len, nread_ptr) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return ERRNO_BADF;
        }
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        const iovs_view = new Uint32Array(buffer.buffer, iovs_ptr, iovs_len * 2);
        const [nerad_and_read_data, ret] = wasi_farm_ref.fd_read(mapped_fd, iovs_view);
        if (nerad_and_read_data) {
          const iovecs = Iovec.read_bytes_array(buffer, iovs_ptr, iovs_len);
          const [nread, read_data] = nerad_and_read_data;
          buffer.setUint32(nread_ptr, nread, true);
          let nreaded = 0;
          for (const iovec of iovecs) {
            if (nreaded + iovec.buf_len >= read_data.length) {
              buffer8.set(read_data, iovec.buf);
              break;
            }
            buffer8.set(read_data.slice(nreaded, nreaded + iovec.buf_len), iovec.buf);
            nreaded += iovec.buf_len;
          }
        }
        return ret;
      }, fd_readdir(fd, buf_ptr, buf_len, cookie, buf_used_ptr) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return [void 0, ERRNO_BADF];
        }
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        const [nerad_and_read_data, ret] = wasi_farm_ref.fd_readdir(mapped_fd, buf_len, cookie);
        if (nerad_and_read_data) {
          const [read_data, buf_used] = nerad_and_read_data;
          buffer.setUint32(buf_used_ptr, buf_used, true);
          buffer8.set(read_data, buf_ptr);
        }
        return ret;
      }, fd_renumber(fd, to) {
        self2.check_fds();
        const [mapped_to, wasi_farm_ref_to] = self2.get_fd_and_wasi_ref(to);
        if (mapped_to !== void 0 && wasi_farm_ref_to !== void 0) {
          const ret = wasi_farm_ref_to.fd_close(mapped_to);
          self2.check_fds();
          if (ret !== ERRNO_SUCCESS) {
            return ret;
          }
        }
        if (self2.fd_map[to]) {
          throw new Error("fd is already mapped");
        }
        self2.fd_map[to] = self2.fd_map[fd];
        self2.fd_map[fd] = void 0;
        return ERRNO_SUCCESS;
      }, fd_seek(fd, offset, whence, newoffset_ptr) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return [void 0, ERRNO_BADF];
        }
        const [newoffset, ret] = wasi_farm_ref.fd_seek(mapped_fd, offset, whence);
        if (newoffset) {
          const buffer = new DataView(self2.inst.exports.memory.buffer);
          buffer.setBigUint64(newoffset_ptr, newoffset, true);
        }
        return ret;
      }, fd_sync(fd) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return ERRNO_BADF;
        }
        return wasi_farm_ref.fd_sync(mapped_fd);
      }, fd_tell(fd, newoffset_ptr) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return [void 0, ERRNO_BADF];
        }
        const [newoffset, ret] = wasi_farm_ref.fd_tell(mapped_fd);
        if (newoffset) {
          const buffer = new DataView(self2.inst.exports.memory.buffer);
          buffer.setBigUint64(newoffset_ptr, newoffset, true);
        }
        return ret;
      }, fd_write(fd, iovs_ptr, iovs_len, nwritten_ptr) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return ERRNO_BADF;
        }
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        const iovecs = Ciovec.read_bytes_array(buffer, iovs_ptr, iovs_len);
        const data = new Uint8Array(iovecs.reduce((acc, iovec) => acc + iovec.buf_len, 0));
        let nwritten = 0;
        for (const iovec of iovecs) {
          data.set(buffer8.slice(iovec.buf, iovec.buf + iovec.buf_len), nwritten);
          nwritten += iovec.buf_len;
        }
        const [written, ret] = wasi_farm_ref.fd_write(mapped_fd, data);
        if (written) {
          buffer.setUint32(nwritten_ptr, written, true);
        }
        return ret;
      }, path_create_directory(fd, path_ptr, path_len) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return ERRNO_BADF;
        }
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        const path = buffer8.slice(path_ptr, path_ptr + path_len);
        return wasi_farm_ref.path_create_directory(mapped_fd, path);
      }, path_filestat_get(fd, flags, path_ptr, path_len, filestat_ptr) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return [void 0, ERRNO_BADF];
        }
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        const path = buffer8.slice(path_ptr, path_ptr + path_len);
        const [filestat, ret] = wasi_farm_ref.path_filestat_get(mapped_fd, flags, path);
        if (filestat) {
          filestat.write_bytes(buffer, filestat_ptr);
        }
        return ret;
      }, path_filestat_set_times(fd, flags, path_ptr, path_len, atim, mtim, fst_flags) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return [void 0, ERRNO_BADF];
        }
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        const path = buffer8.slice(path_ptr, path_ptr + path_len);
        return wasi_farm_ref.path_filestat_set_times(mapped_fd, flags, path, atim, mtim, fst_flags);
      }, path_link(old_fd, old_flags, old_path_ptr, old_path_len, new_fd, new_path_ptr, new_path_len) {
        self2.check_fds();
        const [mapped_old_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(old_fd);
        const [mapped_new_fd, wasi_farm_ref_new] = self2.get_fd_and_wasi_ref(new_fd);
        if (mapped_old_fd === void 0 || wasi_farm_ref === void 0 || mapped_new_fd === void 0 || wasi_farm_ref_new === void 0) {
          return ERRNO_BADF;
        }
        if (wasi_farm_ref !== wasi_farm_ref_new) {
          return ERRNO_BADF;
        }
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        const old_path = buffer8.slice(old_path_ptr, old_path_ptr + old_path_len);
        const new_path = buffer8.slice(new_path_ptr, new_path_ptr + new_path_len);
        return wasi_farm_ref.path_link(mapped_old_fd, old_flags, old_path, mapped_new_fd, new_path);
      }, path_open(fd, dirflags, path_ptr, path_len, oflags, fs_rights_base, fs_rights_inheriting, fs_flags, opened_fd_ptr) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref_n] = self2.get_fd_and_wasi_ref_n(fd);
        if (mapped_fd === void 0 || wasi_farm_ref_n === void 0) {
          return ERRNO_BADF;
        }
        const wasi_farm_ref = self2.wasi_farm_refs[wasi_farm_ref_n];
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        const path = buffer8.slice(path_ptr, path_ptr + path_len);
        const [opened_fd, ret] = wasi_farm_ref.path_open(mapped_fd, dirflags, path, oflags, fs_rights_base, fs_rights_inheriting, fs_flags);
        if (opened_fd) {
          if (self2.fd_map.includes([opened_fd, wasi_farm_ref_n])) {
            throw new Error("opened_fd already exists");
          }
          const mapped_opened_fd = self2.map_new_fd_and_notify(opened_fd, wasi_farm_ref_n);
          const buffer = new DataView(self2.inst.exports.memory.buffer);
          buffer.setUint32(opened_fd_ptr, mapped_opened_fd, true);
        }
        return ret;
      }, path_readlink(fd, path_ptr, path_len, buf_ptr, buf_len, buf_used_ptr) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return [void 0, ERRNO_BADF];
        }
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        const path = buffer8.slice(path_ptr, path_ptr + path_len);
        const [buf, ret] = wasi_farm_ref.path_readlink(mapped_fd, path, buf_len);
        if (buf) {
          const buffer = new DataView(self2.inst.exports.memory.buffer);
          buffer.setUint32(buf_used_ptr, buf.length, true);
          buffer8.set(buf, buf_ptr);
        }
        return ret;
      }, path_remove_directory(fd, path_ptr, path_len) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return ERRNO_BADF;
        }
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        const path = buffer8.slice(path_ptr, path_ptr + path_len);
        return wasi_farm_ref.path_remove_directory(mapped_fd, path);
      }, path_rename(old_fd, old_path_ptr, old_path_len, new_fd, new_path_ptr, new_path_len) {
        self2.check_fds();
        const [mapped_old_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(old_fd);
        const [mapped_new_fd, wasi_farm_ref_new] = self2.get_fd_and_wasi_ref(new_fd);
        if (mapped_old_fd === void 0 || wasi_farm_ref === void 0 || mapped_new_fd === void 0 || wasi_farm_ref_new === void 0) {
          return ERRNO_BADF;
        }
        if (wasi_farm_ref !== wasi_farm_ref_new) {
          return ERRNO_BADF;
        }
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        const old_path = buffer8.slice(old_path_ptr, old_path_ptr + old_path_len);
        const new_path = buffer8.slice(new_path_ptr, new_path_ptr + new_path_len);
        return wasi_farm_ref.path_rename(mapped_old_fd, old_path, mapped_new_fd, new_path);
      }, path_symlink(old_path_ptr, old_path_len, fd, new_path_ptr, new_path_len) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return ERRNO_BADF;
        }
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        const old_path = buffer8.slice(old_path_ptr, old_path_ptr + old_path_len);
        const new_path = buffer8.slice(new_path_ptr, new_path_ptr + new_path_len);
        return wasi_farm_ref.path_symlink(old_path, mapped_fd, new_path);
      }, path_unlink_file(fd, path_ptr, path_len) {
        self2.check_fds();
        const [mapped_fd, wasi_farm_ref] = self2.get_fd_and_wasi_ref(fd);
        if (mapped_fd === void 0 || wasi_farm_ref === void 0) {
          return ERRNO_BADF;
        }
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer);
        const path = buffer8.slice(path_ptr, path_ptr + path_len);
        return wasi_farm_ref.path_unlink_file(mapped_fd, path);
      }, poll_oneoff(in_ptr, out_ptr, nsubscriptions, stored_events_count_ptr) {
        if (nsubscriptions === 0) {
          return ERRNO_INVAL;
        }
        if (nsubscriptions > 1) {
          console.error("poll_oneoff: only a single subscription is supported");
          return ERRNO_NOTSUP;
        }
        const buffer = new DataView(self2.inst.exports.memory.buffer);
        const s = Subscription.read_bytes(buffer, in_ptr);
        const eventtype = s.eventtype;
        const clockid = s.clockid;
        const timeout = s.timeout;
        if (eventtype !== EVENTTYPE_CLOCK) {
          console.error("poll_oneoff: only clock subscriptions are supported");
          return ERRNO_NOTSUP;
        }
        let getNow = void 0;
        if (clockid === CLOCKID_MONOTONIC) {
          getNow = () => BigInt(Math.round(performance.now() * 1e6));
        } else if (clockid === CLOCKID_REALTIME) {
          getNow = () => BigInt((/* @__PURE__ */ new Date()).getTime()) * 1000000n;
        } else {
          return ERRNO_INVAL;
        }
        const endTime = ((s.flags & SUBCLOCKFLAGS_SUBSCRIPTION_CLOCK_ABSTIME) !== 0 ? timeout : getNow() + timeout) - s.precision;
        while (endTime > getNow()) {
        }
        const event = new Event(s.userdata, ERRNO_SUCCESS, eventtype);
        event.write_bytes(buffer, out_ptr);
        buffer.setUint32(stored_events_count_ptr, 1, true);
        return ERRNO_SUCCESS;
      }, proc_exit(exit_code) {
        self2.check_fds();
        throw new WASIProcExit(exit_code);
      }, proc_raise(sig) {
        self2.check_fds();
        throw `raised signal ${sig}`;
      }, sched_yield() {
        self2.check_fds();
      }, random_get(buf, buf_len) {
        self2.check_fds();
        const buffer8 = new Uint8Array(self2.inst.exports.memory.buffer).subarray(buf, buf + buf_len);
        if ("crypto" in globalThis && !(self2.inst.exports.memory.buffer instanceof SharedArrayBuffer)) {
          for (let i = 0; i < buf_len; i += 65536) {
            crypto.getRandomValues(buffer8.subarray(i, i + 65536));
          }
        } else {
          for (let i = 0; i < buf_len; i++) {
            buffer8[i] = Math.random() * 256 | 0;
          }
        }
      }, sock_recv(_fd, _ri_data, _ri_flags) {
        self2.check_fds();
        throw "sockets not supported";
      }, sock_send(_fd, _si_data, _si_flags) {
        self2.check_fds();
        throw "sockets not supported";
      }, sock_shutdown(_fd, _how) {
        self2.check_fds();
        throw "sockets not supported";
      }, sock_accept(_fd, _flags) {
        self2.check_fds();
        throw "sockets not supported";
      } };
      this.wasiThreadImport = { "thread-spawn": (start_arg) => {
        self2.check_fds();
        if (!self2.can_thread_spawn || !self2.thread_spawner) {
          throw new Error("thread_spawn is not allowed");
        }
        const thread_id = self2.thread_spawner.thread_spawn(start_arg, self2.args, self2.env, self2.fd_map);
        return thread_id;
      } };
    }
  };

  // src/thread.js
  self.onmessage = ({ data }) => {
    thread_spawn_on_worker(data).catch(
      (error) => postMessage({ msg: "error", error })
    );
  };
})();
