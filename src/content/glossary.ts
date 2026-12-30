export type TermId =
  | 'hit'
  | 'stand'
  | 'double'
  | 'split'
  | 'surrender'
  | 'hard'
  | 'soft'
  | 'basic-strategy'
  | 'running-count'
  | 'true-count'
  | 'penetration'
  | 'blackjack'
  | 'push'
  | 'bust'
  | 'shoe';

export interface Term {
  id: TermId;
  term: string;
  /** One line, used in tooltips. */
  short: string;
  /** Beginner explanation for the Learn page. */
  long: string;
  example: string;
}

export const GLOSSARY: Record<TermId, Term> = {
  hit: {
    id: 'hit',
    term: 'Hit',
    short: 'Take one more card.',
    long: 'Ask the dealer for another card. You can hit as many times as you like, but if your total goes over 21 you bust and lose right away — even if the dealer busts later.',
    example: 'You have 7 + 5 = 12 and the dealer shows a 10. Hitting is better than standing, because 12 almost never wins on its own.',
  },
  stand: {
    id: 'stand',
    term: 'Stand',
    short: 'Keep your total and end your turn.',
    long: 'Stop taking cards. Your hand is finished and the dealer plays next. Standing on a low total makes sense when the dealer shows a weak card (2–6), because the dealer must keep drawing and often busts.',
    example: 'You have 10 + 3 = 13 and the dealer shows a 5. Stand and let the dealer take the risk.',
  },
  double: {
    id: 'double',
    term: 'Double down',
    short: 'Double your bet, take exactly one card.',
    long: 'Put out a second bet equal to the first, receive exactly one more card, and your turn ends. Use it when you are likely to win — typically 10 or 11 against a weaker dealer card.',
    example: '6 + 5 = 11 against a dealer 6: double. Any 10-value card gives you 21.',
  },
  split: {
    id: 'split',
    term: 'Split',
    short: 'Turn a pair into two separate hands.',
    long: 'When your first two cards have the same value, you can place a second bet and play them as two hands. Each hand gets a new second card. Split aces get only one card each, and 21 after a split pays 1:1, not 3:2.',
    example: 'Always split aces and 8s. Never split 10s or 5s.',
  },
  surrender: {
    id: 'surrender',
    term: 'Surrender',
    short: 'Give up the hand and get half your bet back.',
    long: 'Late surrender lets you fold your first two cards after the dealer checks for blackjack. You lose half your bet instead of risking all of it. It is only correct for a few very bad hands.',
    example: 'Hard 16 against a dealer 10: surrender loses 50%, playing it out loses about 54% on average.',
  },
  hard: {
    id: 'hard',
    term: 'Hard hand',
    short: 'No ace counted as 11.',
    long: 'A hand with no ace, or where every ace must count as 1. One more big card can bust a hard hand.',
    example: '10 + 6 = hard 16. A + 6 + 9 = hard 16 (the ace has to count as 1).',
  },
  soft: {
    id: 'soft',
    term: 'Soft hand',
    short: 'An ace is counted as 11.',
    long: 'A hand where an ace counts as 11. It is "soft" because the ace can drop to 1 if you draw a big card, so one more card can never bust you.',
    example: 'A + 6 = soft 17. Hit it: a 10 turns it into hard 17, not a bust.',
  },
  'basic-strategy': {
    id: 'basic-strategy',
    term: 'Basic strategy',
    short: 'The mathematically best play for every hand.',
    long: 'A chart, computed by simulation, that tells you the best move for your hand against each dealer up-card under a given set of rules. Learn it before counting — counting only adds a small edge on top of it.',
    example: 'With hard 12, stand against 4–6 and hit against everything else.',
  },
  'running-count': {
    id: 'running-count',
    term: 'Running count',
    short: 'Sum of Hi-Lo tags for every card seen since the shuffle.',
    long: 'Start at 0 after a shuffle. Add +1 for each 2–6 you see, 0 for 7–9, and −1 for each 10, J, Q, K or ace. A positive count means more high cards are left in the shoe.',
    example: 'Cards 4, K, 3, 8, A, 6 → +1 −1 +1 +0 −1 +1 = +1.',
  },
  'true-count': {
    id: 'true-count',
    term: 'True count',
    short: 'Running count ÷ decks remaining.',
    long: 'The running count means more when fewer cards remain. Dividing by the decks left (estimated from the discard tray) gives a value you can compare between shoes.',
    example: 'Running count +12 with 3 decks left → true count +4.',
  },
  penetration: {
    id: 'penetration',
    term: 'Deck penetration',
    short: 'How much of the shoe is dealt before shuffling.',
    long: 'The dealer places a cut card in the shoe. When it comes out, the shoe is shuffled after the round. Deeper penetration (e.g. 80%) lets counts grow larger and more useful.',
    example: '6 decks at 75% penetration: 234 of 312 cards are dealt before a shuffle.',
  },
  blackjack: {
    id: 'blackjack',
    term: 'Blackjack',
    short: 'An ace plus a 10-value card as your first two cards.',
    long: 'A two-card 21, also called a natural. It pays 3:2 at good tables (6:5 at worse ones) unless the dealer also has blackjack, which is a push.',
    example: 'A♠ + K♥ on a 10-chip bet pays 15 at 3:2, but only 12 at 6:5.',
  },
  push: {
    id: 'push',
    term: 'Push',
    short: 'A tie. Your bet is returned.',
    long: 'When you and the dealer finish with the same total, nobody wins and your bet comes back.',
    example: 'You stand on 19, the dealer finishes on 19: push.',
  },
  bust: {
    id: 'bust',
    term: 'Bust',
    short: 'Going over 21.',
    long: 'A hand over 21 loses immediately. Because the player acts first, a player bust loses even if the dealer would have busted too — this is the house edge.',
    example: '10 + 6 + 8 = 24: bust.',
  },
  shoe: {
    id: 'shoe',
    term: 'Shoe',
    short: 'The box holding several shuffled decks.',
    long: 'Casinos deal from a shoe of 6 or 8 decks so they shuffle less often. Cards slide out one at a time, face down.',
    example: 'This table uses a configurable 1–8 deck shoe with a visible cut card.',
  },
};

export const LEARN_ORDER: TermId[] = [
  'hit',
  'stand',
  'double',
  'split',
  'surrender',
  'hard',
  'soft',
  'basic-strategy',
  'running-count',
  'true-count',
  'penetration',
];
