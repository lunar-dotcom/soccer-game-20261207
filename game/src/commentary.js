// commentary.js — the broadcast booth: 201 original commentary lines
// across 31 event kinds, plus a context builder that weaves in the scorer,
// the minute, the score, the stadium and the weather. The ticker and the
// highlight reel both speak from here.

export const COMMENTARY_BANKS = {
  kickoff: [
    'The away end unfurls its banners as the ball rolls.',
    'A hush, a whistle, and the noise comes flooding back.',
    'And we are under way — the crowd finds its voice.',
    'The whistle goes and the whole ground rises as one.',
    'Off we go, then, under a wall of noise.',
    'First touch of the ball, and the away end is already bouncing.',
    'A roar rolls around the bowl as we get started.',
    'The captains shake hands, the coin is forgotten, we play.',
  ],
  pass: [
    'They are knocking it around with a swagger now.',
    'Every angle covered, every option open.',
    'The press is being passed around like a hot potato.',
    'Silky stuff in the middle of the park.',
    'Neat triangle in midfield.',
    'They are moving it with real patience.',
    'One touch, two touch, lovely rhythm.',
    'The ball is doing the running for them.',
    'Crisp, confident, and always an option either side.',
    'That is training-ground stuff, zipped into feet.',
    'Patience, patience — waiting for the gap to appear.',
    'Every pass drags a marker two steps out of shape.',
    'The midfield is purring like an engine.',
    'Short, sharp, and suddenly they are thirty metres upfield.',
  ],
  through: [
    'The runner does not break stride — inch perfect!',
    'He saw the run before the runner made it!',
    'Threaded through the gap!',
    'What a ball into the channel!',
    'Split the centre-backs with a pass like a scalpel!',
    'The weight on that is absolutely perfect!',
    'One pass and the whole defence is turned around!',
    'Vision, timing, execution — a pass to frame!',
  ],
  cross: [
    'Hung up in the floodlights, attackers queuing up!',
    'A delicious ball, right into the corridor of uncertainty!',
    'Swung in from the flank — the box is loaded!',
    'A teasing delivery, begging for a forehead!',
    'Whipped across the face of goal!',
    'The winger stands it up at the far post!',
    'Driven low and hard, defenders facing their own goal!',
  ],
  shot: [
    'He could not have hit it cleaner!',
    'The keeper is rooted as it whistles past!',
    'Struck through a crowd of legs!',
    'He lets fly!',
    'Struck with real venom!',
    'Hit it first time — no backlift needed!',
    'The crowd holds its breath as he pulls the trigger!',
    'That was travelling!',
    'Wraps his foot around it, bending it away!',
    'An absolute rocket of a strike!',
    'He had one thing in mind there!',
  ],
  save: [
    'Strong hand, stronger nerve!',
    'He makes himself enormous in that goal!',
    'That is why they pay him the big crowns!',
    'The keeper springs across — what a stop!',
    'Strong wrists from the goalkeeper!',
    'Fingertips! He has kept that out by a whisker!',
    'That is a save for the highlight reel!',
    'Down quickly, and he holds on too!',
    'The keeper reads it all the way!',
    'How has he kept that out?!',
    'A wall in gloves, that is what he is today!',
  ],
  post: [
    'The woodwork denies them again!',
    'A coat of paint away from glory!',
    'Off the woodwork! So close!',
    'It rattles the frame of the goal!',
    'The post is still shaking!',
    'Inches away — the keeper was beaten all ends up!',
    'That deserved a goal, it really did!',
  ],
  tackle: [
    'He timed that to the split second.',
    'The ball, the man, in that order — perfect.',
    'A crunching, perfectly timed tackle.',
    'Won back with real appetite.',
    'He read that like a book and stepped in.',
    'The crowd loves that — a tackle to lift the roof.',
    'No foul, just timing and courage.',
    'Snapped into the challenge and came away with it.',
  ],
  foul: [
    'The referee has seen enough of that.',
    'A little tug, a big consequence.',
    'The referee reaches for a decision.',
    'That one was late — free kick.',
    'He knew exactly what he was doing there.',
    'A professional foul, and the crowd howls.',
    'Clumsy rather than malicious, but a foul all the same.',
    'The whistle stops a promising break.',
  ],
  yellow: [
    'He will need to be careful from here on.',
    'The notebook comes out, the crowd approves.',
    'Into the book he goes.',
    'The card is out — he will have to walk a tightrope now.',
    'No complaints, that was a booking all day.',
    'A yellow card, and the manager winces on the touchline.',
  ],
  red: [
    'The away bench is on its feet — they smell blood now.',
    'Ten against eleven, and a mountain to climb.',
    'He is off! The referee had no choice!',
    'Second yellow, and his afternoon is over!',
    'Down to ten men — the whole shape of this match changes!',
    'The long walk to the tunnel, head in hands.',
  ],
  corner: [
    'The keeper is coming for this one, surely.',
    'Bodies everywhere as the ball swings in.',
    'Corner kick, and the big men come up.',
    'Swing it in — the box is loaded.',
    'The away end sucks in a breath as the corner is placed.',
    'Every shirt in the area, jostling for a yard.',
    'A chance from the set piece, the crowd senses it.',
  ],
  goal: [
    'The net nearly comes off its moorings!',
    'He wheels away, arms wide, into the adoring crowd!',
    'What a moment, what a noise, what a goal!',
    'GOAL! The net bulges and the stand erupts!',
    'It is in! Pandemonium behind the goal!',
    'What a finish — the keeper never stood a chance!',
    'The roof comes off this place!',
    'Scenes! Absolute scenes in the home end!',
    'Buried! And the celebration spills toward the corner flag!',
    'That is the moment this crowd came for!',
    'Clinical, ruthless, unstoppable!',
  ],
  equaliser: [
    'From despair to delirium in a single swing of the boot!',
    'Level again — and this game refuses to settle!',
    'The equaliser, and the momentum swings like a pendulum!',
    'All square, and now it is anyone\'s game!',
  ],
  winner: [
    'The clock is their friend now, and the enemy of the rest!',
    'That might just be the winner!',
    'Late, late drama — the bench empties!',
    'Heartbreak at one end, delirium at the other!',
  ],
  offside: [
    'The flag spares the defence its blushes.',
    'A toe, a knee, a fraction — offside it is.',
    'Flag up — caught a step too eager.',
    'Offside. The line held its nerve.',
    'He timed it a fraction too early.',
    'The assistant\'s flag kills the celebration stone dead.',
  ],
  penalty: [
    'The taker will not look at the keeper. The keeper will not blink.',
    'Penalty! The referee points to the spot!',
    'No doubt about that one — spot kick!',
    'The keeper bounces on his line, the taker places the ball.',
    'Twelve yards, one kick, a stadium holding its breath.',
  ],
  substitution: [
    'The manager is changing the shape, not just the legs.',
    'Fresh legs coming on, the manager rolls the dice.',
    'A change, and the crowd applauds the departing player.',
    'New energy for the final stretch.',
    'The board goes up — a tactical switch.',
  ],
  injury: [
    'The crowd applauds him off, a sporting touch.',
    'He is down and the physio is sprinting on.',
    'That looks like a sore one — play stops.',
    'Concern on the bench as he stays down.',
    'He cannot continue, the stretcher party is ready.',
  ],
  halftime: [
    'The managers earn their crowns in the next fifteen minutes.',
    'Half time — time to regroup and rethink.',
    'Forty-five minutes gone, and plenty to discuss.',
    'The whistle sends them in, the crowd buzzing.',
    'A half of two stories, and the second act awaits.',
  ],
  fulltime: [
    'The players sink to their knees, spent and smiling.',
    'Full time — the whistle ends it.',
    'That is the final word from the referee.',
    'It is over, and the celebrations can begin.',
    'Ninety minutes of drama comes to a close.',
  ],
  crowd: [
    'Scarves up, voices up — this is what it is all about.',
    'The drum in the home end has not stopped all night.',
    'The home end is in full voice now.',
    'Listen to that noise — this place is bouncing.',
    'Flags waving, scarves twirling, a sea of colour.',
    'The away fans are making themselves heard too.',
    'A wall of sound rolls down from the stands.',
  ],
  weather: [
    'The ball is holding up on this surface, runners beware.',
    'The surface is greasy and the ball is skidding on.',
    'Conditions are playing their part in this one.',
    'You can see the breath of the players in the cold air.',
    'The floodlights cut through the gloom beautifully.',
    'A night made for football, whatever the sky is doing.',
  ],
  pressure: [
    'They can smell a goal here, the crowd can too.',
    'The box is a pinball machine right now.',
    'They are camped in the final third now.',
    'Wave after wave of pressure — something has to give.',
    'The defence is creaking under this onslaught.',
    'Every clearance comes straight back at them.',
    'The momentum is all one way at the moment.',
  ],
  counter: [
    'Numbers streaming forward, the defence back-pedalling!',
    'And suddenly they are away on the counter!',
    'Three against two, the break is on!',
    'From their own box to the edge of the other in seconds!',
    'That is the danger of committing men forward!',
  ],
  var: [
    'Hold on — the referee has a finger to his ear. VAR is checking this one.',
    'The celebrations pause. The review room is drawing its lines.',
    'Nobody move. The tightest of calls is under the microscope.',
    'The big screen says CHECKING, and the whole ground holds its breath.',
    'Lines on the screen, hearts in mouths — this is the modern game.',
    'The referee waits for word from the review room…',
  ],
  varDisallowed: [
    'The lines do not lie, however cruel they look.',
    'Centimetres. Football can be a heartless game.',
    'The away end erupts; the home end sinks into its seats.',
    'Chalked off — the flag was right all along.',
    'Agony. The goal that never was.',
  ],
  varStands: [
    'The lines are drawn and the goal STANDS!',
    'Onside by a whisker — the celebrations can restart!',
    'Reviewed, measured, confirmed. What a moment!',
    'The review room gives it, and the roof comes off again!',
  ],
  promotion: [
    'Promotion parties will run long into the night!',
    'Up they go — a season of graft rewarded!',
    'The fans pour toward the pitch; this club is going up!',
    'Division One football next season. Pinch yourselves!',
  ],
  relegation: [
    'Relegation confirmed, and the away end falls silent.',
    'Down they go — a long season ends in tears.',
    'The trapdoor opens. Rebuilding starts tomorrow.',
  ],
  academy: [
    'An academy graduate steps into the light!',
    'One of their own — the youth system delivers again!',
    'The crowd loves a homegrown hero!',
  ],
};

export const COMMENTARY_LINE_COUNT = Object.values(COMMENTARY_BANKS)
  .reduce((sum, lines) => sum + lines.length, 0);
export const COMMENTARY_EVENT_KINDS = Object.keys(COMMENTARY_BANKS).length;

export function pickCommentary(rng, kind) {
  const bank = COMMENTARY_BANKS[kind] || COMMENTARY_BANKS.pass;
  return bank[Math.floor(rng() * bank.length)];
}

// A goal line with the scorer, minute, score and stadium woven in.
export function goalCommentary(rng, scorerName, teamName, score, minute, stadium) {
  const lead = pickCommentary(rng, 'goal');
  const context = score[0] === score[1]
    ? pickCommentary(rng, 'equaliser')
    : minute >= 80
      ? pickCommentary(rng, 'winner')
      : `${teamName} lead ${Math.max(...score)}–${Math.min(...score)} at ${stadium}.`;
  return `${lead} ${scorerName} scores for ${teamName} in the ${minute}th minute! ${context}`;
}

export function kickoffCommentary(rng, homeName, awayName, stadium, weatherLabel) {
  return `${pickCommentary(rng, 'kickoff')} ${homeName} against ${awayName} at ${stadium}, ` +
    `conditions: ${weatherLabel.toLowerCase()}.`;
}

export function fullTimeCommentary(rng, homeName, awayName, score) {
  const lead = pickCommentary(rng, 'fulltime');
  if (score[0] === score[1]) return `${lead} ${homeName} ${score[0]}–${score[1]} ${awayName}, honours even.`;
  const winner = score[0] > score[1] ? homeName : awayName;
  return `${lead} ${winner} take it ${Math.max(...score)}–${Math.min(...score)}.`;
}
