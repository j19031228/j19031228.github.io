/* 课目数据分片加载：拦 data/lessons/{id}.json 请求，从 7 个 shard 里取。
   目的：静态托管时把上传文件数从 1200+ 降到几十个。 */
(function () {
  const idxPromise = fetch('data/shards/index.json')
    .then(r => (r.ok ? r.json() : null))
    .catch(() => null);
  const shardCache = {};

  async function fetchGz(path) {
    const r = await fetch(path);
    if (!r.ok) return null;
    if (typeof DecompressionStream === 'undefined') {
      // 老浏览器兜底：直接按文本解析（未压缩的分片）
      const t = await r.text();
      try { return JSON.parse(t); } catch (e) { return null; }
    }
    const stream = r.body.pipeThrough(new DecompressionStream('gzip'));
    const text = await new Response(stream).text();
    return JSON.parse(text);
  }

  async function getShard(id) {
    const idx = await idxPromise;
    if (!idx) return null;
    const name = idx[id];
    if (!name) return null;
    if (!shardCache[name]) {
      shardCache[name] = fetchGz(`data/shards/${name}.json.gz`)
        .catch(() => fetchGz(`data/shards/${name}.json`));
    }
    return shardCache[name];
  }

  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    try {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const m = url.match(/data\/(?:lessons|lessons115)\/([0-9]+)\.json/);
      if (m) {
        const shard = await getShard(m[1]);
        if (shard && shard[m[1]]) {
          return new Response(JSON.stringify(shard[m[1]]), {
            status: 200,
            headers: { 'Content-Type': 'application/json; charset=utf-8' }
          });
        }
      }
    } catch (e) { }
    return origFetch(input, init);
  };

  window.BCZ_SHARDS = { get: getShard };
})();
