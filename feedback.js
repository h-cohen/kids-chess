const melodies = {move:[523,659], capture:[587,784,880], win:[523,659,784,1047], invalid:[167,146]};
let context;

export function sound(kind, enabled) {
  if (!enabled) return;
  const Audio = window.AudioContext ?? window.webkitAudioContext;
  if (!Audio) return;
  try {
    context ??= new Audio();
    context.resume().catch(() => {});
    const buzz = kind === 'invalid';
    melodies[kind].forEach((pitch, index) => {
      const start = context.currentTime + index * (buzz ? .07 : .075);
      const wave = context.createOscillator();
      const volume = context.createGain();
      wave.type = buzz ? 'triangle' : 'sine';
      wave.frequency.value = pitch;
      volume.gain.setValueAtTime(.001, start);
      volume.gain.exponentialRampToValueAtTime(buzz ? .055 : .11, start + .018);
      volume.gain.exponentialRampToValueAtTime(.001, start + .19);
      wave.connect(volume).connect(context.destination);
      wave.start(start);
      wave.stop(start + .2);
    });
  } catch {}
}

let animation;
export function celebrate(canvas) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  cancelAnimationFrame(animation);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const {innerWidth:width, innerHeight:height} = window;
  const scale = Math.min(devicePixelRatio, 2);
  canvas.width = width * scale;
  canvas.height = height * scale;
  ctx.scale(scale,scale);
  const colors = ['#533ccb','#e2aa36','#ff947c','#59bb9c','#b298ef','#e9c84a'];
  const bits = Array.from({length:95}, (_,index) => ({
    x:width/2, y:height*.44, vx:(Math.random()-.5)*17, vy:-Math.random()*14-2,
    angle:Math.random()*7, spin:(Math.random()-.5)*.28, color:colors[index%colors.length], size:Math.random()*7+4,
  }));
  let first;
  let last;
  function frame(time) {
    first ??= time;
    const tick = Math.min((time - (last ?? time)) / 16.7, 2);
    last = time;
    ctx.clearRect(0,0,width,height);
    if (time - first > 2000) return;
    ctx.globalAlpha = Math.min(1,(2000 - (time-first))/350);
    for (const bit of bits) {
      bit.x += bit.vx*tick;
      bit.y += bit.vy*tick;
      bit.vy += .34*tick;
      bit.angle += bit.spin*tick;
      ctx.save();
      ctx.translate(bit.x,bit.y);
      ctx.rotate(bit.angle);
      ctx.fillStyle = bit.color;
      ctx.fillRect(-bit.size/2,-bit.size/2,bit.size,bit.size*.58);
      ctx.restore();
    }
    animation = requestAnimationFrame(frame);
  }
  animation = requestAnimationFrame(frame);
}
