(() => {
  const channels = 5;
  const width = 512;
  const depth = 8;
  // Six neurons carry the tick and five running outputs. The other 506 are hinges.
  const blockSize = width - channels - 1;

  function encodeNetwork(rows, frames) {
    const changes = new Map();
    function add(at, channel, weight) {
      if (!changes.has(at)) changes.set(at, Array(channels).fill(0));
      changes.get(at)[channel] += weight;
    }
    for (let channel = 0; channel < channels; channel++) {
      rows[channel].forEach((tick, index) => {
        const sign = index % 2 ? -1 : 1;
        add(tick - 1, channel, sign);
        add(tick, channel, -sign);
      });
    }
    const hinges = [...changes].sort(([a], [b]) => a - b)
      .filter(([, weights]) => weights.some(Boolean))
      .map(([at, weights]) => [-at, ...weights]);
    if (hinges.length > blockSize * depth) throw Error('Replay exceeds the network width');
    const layers = Array.from({length: depth}, (_, i) =>
      hinges.slice(i * blockSize, (i + 1) * blockSize));
    return {architecture: 'relu-512x8', width, depth, frames,
      lastTick: Math.max(frames, ...rows.map(row => row.at(-1) ?? 0)), layers};
  }

  function controlsAt(network, tick, output) {
    output.fill(0);
    tick = Math.max(0, tick);
    for (const layer of network.layers) {
      for (let k = 0; k < channels; k++) output[k] = Math.max(0, output[k]);
      for (const row of layer) {
        const hinge = tick + row[0];
        if (hinge <= 0) continue;
        for (let k = 0; k < channels; k++) output[k] += hinge * row[k + 1];
      }
    }
    return output;
  }

  function toReplayRows(network) {
    if (network.architecture !== 'relu-512x8' || network.width !== width ||
        network.depth !== depth || network.layers.length !== depth ||
        !Number.isSafeInteger(network.lastTick) || network.lastTick < network.frames ||
        network.lastTick > 180_000 || network.layers.some(layer => layer.length > blockSize)) {
      throw Error('Invalid TAS network');
    }
    const rows = Array.from({length: channels}, () => []);
    const previous = new Uint8Array(channels);
    const output = new Int32Array(channels);
    for (let tick = 0; tick <= network.lastTick; tick++) {
      controlsAt(network, tick, output);
      for (let channel = 0; channel < channels; channel++) {
        const control = output[channel];
        if (control !== 0 && control !== 1) throw Error('Invalid TAS control at tick ' + tick);
        if (control !== previous[channel]) rows[channel].push(tick);
        previous[channel] = control;
      }
    }
    return rows;
  }

  const api = {encodeNetwork, toReplayRows};
  if (typeof module === 'object') module.exports = api;
  else globalThis.PolyTrackTASNetwork = api;
})();
