'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DATA_DIR } = require('./config');

class JsonStore {
  constructor(name, defaults = {}) {
    this.name = name;
    this.filePath = path.join(DATA_DIR, `${name}.json`);
    this.defaults = defaults;
    this._ensureDir();
    this.data = this._load();
  }

  _ensureDir() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  }

  _load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw);
        return { ...structuredClone(this.defaults), ...parsed };
      }
    } catch (err) {
      console.error(`[store:${this.name}] Failed to load ${this.filePath}:`, err.message);
    }
    const initial = structuredClone(this.defaults);
    this._save(initial);
    return initial;
  }

  _save(data = this.data) {
    this._ensureDir();
    const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.filePath);
  }

  reload() {
    this.data = this._load();
    return this.data;
  }

  commit() {
    this._save(this.data);
  }

  list(collection) {
    if (!Array.isArray(this.data[collection])) this.data[collection] = [];
    return this.data[collection];
  }

  findById(collection, id) {
    return this.list(collection).find((item) => item.id === id) || null;
  }

  insert(collection, record) {
    const items = this.list(collection);
    const now = new Date().toISOString();
    const doc = {
      id: record.id || crypto.randomUUID(),
      ...record,
      createdAt: record.createdAt || now,
      updatedAt: now,
    };
    items.push(doc);
    this.commit();
    return doc;
  }

  update(collection, id, patch) {
    const items = this.list(collection);
    const idx = items.findIndex((item) => item.id === id);
    if (idx === -1) return null;
    items[idx] = {
      ...items[idx],
      ...patch,
      id: items[idx].id,
      createdAt: items[idx].createdAt,
      updatedAt: new Date().toISOString(),
    };
    this.commit();
    return items[idx];
  }

  remove(collection, id) {
    const items = this.list(collection);
    const idx = items.findIndex((item) => item.id === id);
    if (idx === -1) return null;
    const [removed] = items.splice(idx, 1);
    this.commit();
    return removed;
  }

  replaceAll(nextData) {
    this.data = structuredClone(nextData);
    this.commit();
    return this.data;
  }
}

module.exports = { JsonStore };
