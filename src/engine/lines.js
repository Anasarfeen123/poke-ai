// What Blue says when the model can't answer.
const LINES = {
  start: ["Hey, Red! You took your time. I was about to start without you.", "What are you still doing here? Fine. I'll show you how a Champion battles."],
  blueKO: ["One down! You might want to write this down, Red.", "Was that one of your good ones?", "Gramps would be so disappointed in you."],
  redKO: ["Hey! That was my favourite... second favourite.", "Lucky shot. It won't happen twice.", "Fine. I was going to switch anyway."],
  blueSuper: ["Type matchups, Red. Ever heard of them?", "Right where it hurts!"],
  redSuper: ["Ow! Okay, you did do some homework.", "I let you have that one."],
  said: ["Less talking, more battling!", "Yeah, yeah. Smell ya later!", "Bold words from someone in your position."],
  win: ["Hah! I'm the greatest! Go heal up and try again.", "Too easy. Smell ya later, Red!"],
  loss: ["WHAT? Unbelievable! I picked the best Pokémon!", "You got lucky. Again. Rematch, right now!"],
  tie: ["A draw? That's just losing slowly for both of us."],
};
export function cannedLine(kind, last = '') {
  const pool = (LINES[kind] || []).filter((l) => l !== last);
  return pool[Math.floor(Math.random() * pool.length)] || '';
}
