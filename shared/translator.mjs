// One lazily started, CPU-only translator shared by all Antigravity windows.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const workerFile = fileURLToPath(new URL('./worker.py', import.meta.url));

export class Translator {
  constructor(python, idleMs = 90000) {
    this.python = python;
    this.idleMs = idleMs;
    this.queue = [];
    this.active = null;
    this.child = null;
  }

  translate(text, valid = () => true) {
    if (typeof text !== 'string' || !text.trim() || text.length > 4000 || this.queue.length >= 24) {
      return Promise.reject(new Error('请求过长或繁忙'));
    }
    return new Promise((resolve, reject) => {
      this.queue.push({ text, valid, resolve, reject });
      this.pump();
    });
  }

  launch() {
    const child = spawn(this.python, ['-I', '-B', '-X', 'utf8', workerFile], {
      cwd: path.dirname(workerFile), windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'],
    });
    this.child = child;
    const failed = () => {
      if (this.child === child) this.stop('本地翻译器启动或运行失败');
    };
    child.once('error', failed);
    child.once('exit', failed);
    child.stdin.on('error', failed);
    createInterface({ input: child.stdout }).on('line', line => {
      if (this.child !== child || !this.active) return;
      let reply;
      try { reply = JSON.parse(line); } catch { return failed(); }
      clearTimeout(this.timeout);
      const job = this.active;
      this.active = null;
      if (reply.translation) job.resolve(reply.translation);
      else job.reject(new Error('此段暂时无法翻译'));
      this.pump();
    });
  }

  pump() {
    clearTimeout(this.idle);
    if (this.active) return;
    while (this.queue.length && !this.queue[0].valid()) {
      this.queue.shift().reject(new Error('已取消'));
    }
    if (!this.queue.length) {
      this.idle = setTimeout(() => this.stop(), this.idleMs);
      this.idle.unref();
      return;
    }
    if (!this.child) this.launch();
    this.active = this.queue.shift();
    this.timeout = setTimeout(() => this.stop('翻译超时'), 35000);
    this.child.stdin.write(JSON.stringify(this.active.text) + '\n');
  }

  stop(message = '已停止') {
    clearTimeout(this.timeout);
    clearTimeout(this.idle);
    const child = this.child;
    this.child = null;
    child?.kill();
    this.active?.reject(new Error(message));
    this.active = null;
    for (const job of this.queue.splice(0)) job.reject(new Error(message));
  }
}
