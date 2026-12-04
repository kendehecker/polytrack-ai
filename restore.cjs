const fs = require('node:fs');
const path = require('node:path');
const {createSimulator} = require('./simulation.cjs');
const {encode, controller} = require('./policy.cjs');
const track = require('./tracks.cjs').find(t => t.key === process.argv[2]);
if (!track) throw Error('Specify an official track key, such as summer1');
process.chdir(__dirname);
const tas=process.argv.includes('--tas');
if(tas&&track.key!=='summer1')throw Error('TAS weights are available for Summer 1');
const weightsKey=tas?'summer1-tas':track.key;
const destination=tas?'local-models/summer1-tas.json':track.checkpoint;

async function restore() {
  const model = JSON.parse(fs.readFileSync('docs/weights/' + weightsKey + '.json'));
  const geometry = JSON.parse(fs.readFileSync(track.physics));
  const lap = await createSimulator(geometry);
  const driver = controller(model.weights);
  const frames = lap(driver.act, model.frames + 1);
  if (frames !== model.frames) throw Error('Checkpoint did not reproduce the published lap time');
  const checkpoint = {
    version: 1, trackId: track.id, weights: model.weights, observationHz: model.observationHz,
    seed: 19, rng: 19, trials: model.trials, improvements: 0,
    source: {events: model.weights.flat().length},
    imitationPasses: model.imitationPasses,
    ghost: {frames, status: 'available', nickname: tas?'Summer 1 TAS Model':'PolyTrack Driver',
      carStyle: 'AAAAAAAAAAAAAAAAAAAAAA', recording: encode(driver.recording)}
  };
  fs.mkdirSync(path.dirname(destination), {recursive: true});
  fs.writeFileSync(destination, JSON.stringify(checkpoint), {flag:'wx'});
  console.log(track.name + ' · local ghost verified in ' + (frames/1000).toFixed(3) + ' s');
}
restore().catch(error => {console.error(error.message);process.exitCode=1;});
