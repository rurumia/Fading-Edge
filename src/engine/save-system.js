(function createSaveSystem(global) {
  "use strict";

  const SAVE_VERSION = 3;
  const SLOT_COUNT = 3;

  function parse(value) {
    try { return JSON.parse(value || "null"); }
    catch { return null; }
  }

  function clone(value) {
    return value == null ? null : JSON.parse(JSON.stringify(value));
  }

  function createManager({storage, prefix = "fading-edge.manual"} = {}) {
    if (!storage) throw new Error("Save storage is required.");
    const key = slot => `${prefix}.${slot}`;

    function validSlot(slot) {
      return Number.isInteger(slot) && slot >= 1 && slot <= SLOT_COUNT;
    }

    function read(slot) {
      if (!validSlot(slot)) return null;
      let data = null;
      try { data = parse(storage.getItem(key(slot))); }
      catch { return null; }
      if (![1, 2, SAVE_VERSION].includes(data?.saveVersion) || !data.profile) {
        try { data=parse(storage.getItem(`${key(slot)}.backup`)); }
        catch { return null; }
        if(![1,2,SAVE_VERSION].includes(data?.saveVersion)||!data.profile)return null;
        return {...data,saveVersion:SAVE_VERSION,migratedFrom:data.saveVersion<SAVE_VERSION?data.saveVersion:null,recoveredFromBackup:true};
      }
      return {...data, saveVersion:SAVE_VERSION, migratedFrom:data.saveVersion<SAVE_VERSION?data.saveVersion:null,recoveredFromBackup:false};
    }

    function list() {
      return Array.from({length: SLOT_COUNT}, (_, index) => {
        const slot = index + 1;
        const data = read(slot);
        return data ? {
          slot,
          empty: false,
          savedAt: data.savedAt,
          role: data.run?.role || null,
          phase: data.run?.phase || "hall",
          runs: data.profile?.stats?.runs || 0,
          recoveredFromBackup:Boolean(data.recoveredFromBackup)
        } : {slot, empty: true};
      });
    }

    function save(slot, snapshot) {
      if (!validSlot(slot) || !snapshot?.profile) return false;
      const payload = {
        saveVersion: SAVE_VERSION,
        savedAt: new Date().toISOString(),
        profile: clone(snapshot.profile),
        run: clone(snapshot.run),
        runtime: clone(snapshot.runtime)
      };
      try {
        const previous=read(slot);
        if(previous)storage.setItem(`${key(slot)}.backup`,JSON.stringify(previous));
        storage.setItem(key(slot), JSON.stringify(payload));
      }
      catch { return false; }
      return payload;
    }

    function load(slot) {
      const data = read(slot);
      return data ? clone(data) : null;
    }

    function remove(slot) {
      if (!validSlot(slot) || !read(slot)) return false;
      try { storage.removeItem(key(slot));storage.removeItem(`${key(slot)}.backup`); }
      catch { return false; }
      return true;
    }

    function recover(slot) {
      if (!validSlot(slot)) return null;
      let data=null;
      try { data=parse(storage.getItem(`${key(slot)}.backup`)); }
      catch { return null; }
      if(![1,2,SAVE_VERSION].includes(data?.saveVersion)||!data.profile)return null;
      return clone({...data,saveVersion:SAVE_VERSION,migratedFrom:data.saveVersion<SAVE_VERSION?data.saveVersion:null});
    }

    return Object.freeze({list, read, save, load, remove, recover});
  }

  global.GameSaveSystem = Object.freeze({SAVE_VERSION, SLOT_COUNT, createManager});
})(typeof window === "undefined" ? globalThis : window);
