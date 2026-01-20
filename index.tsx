
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Trophy, Info, Users, Settings, Play, RefreshCw, ChevronLeft, Volume2, VolumeX, Home, AlertCircle, Sparkles } from 'lucide-react';

// --- Constants & Types ---

type Suit = 'H' | 'D' | 'C' | 'S'; // Hearts, Diamonds, Clubs, Spades
type Rank = '10' | '9' | '8' | '7' | '6' | '5' | '4' | '3';

interface Card {
  suit: Suit;
  rank: Rank;
  value: number; // 10 is high, 3 is low
  id: string;
}

interface Player {
  id: string;
  name: string;
  hand: Card[];
  score: number;
  isAI: boolean;
  avatar: string;
  lastTrickWinner?: boolean;
}

interface Trick {
  leadSuit?: Suit;
  plays: { playerId: string; card: Card }[];
  winnerId?: string;
}

const SUITS: Suit[] = ['H', 'D', 'C', 'S'];
const SUIT_NAMES = { H: '♥', D: '♦', C: '♣', S: '♠' };
const SUIT_COLORS = { H: '#ef4444', D: '#ef4444', C: '#18181b', S: '#18181b' };

const SOUNDS = {
  cardPlay: 'https://assets.mixkit.co/active_storage/sfx/2014/2014-preview.mp3',
  trickWin: 'https://assets.mixkit.co/active_storage/sfx/1435/1435-preview.mp3',
  roundWin: 'https://assets.mixkit.co/active_storage/sfx/2019/2019-preview.mp3',
  bgMusic: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3'
};

const createDeck = (): Card[] => {
  const deck: Card[] = [];
  SUITS.forEach(suit => {
    const ranks: Rank[] = suit === 'S' 
      ? ['9', '8', '7', '6', '5', '4', '3'] 
      : ['10', '9', '8', '7', '6', '5', '4', '3'];
    
    ranks.forEach(rank => {
      deck.push({
        suit,
        rank,
        value: parseInt(rank),
        id: `${rank}${suit}-${Math.random().toString(36).substr(2, 9)}`
      });
    });
  });
  return deck;
};

// --- Helper for Couleur Rule ---
const hasCouleur = (hand: Card[]): boolean => {
  if (hand.length < 5) return false;
  const firstSuit = hand[0].suit;
  return hand.every(c => c.suit === firstSuit);
};

// --- Components ---

const CardView: React.FC<{ 
  card?: Card; 
  hidden?: boolean; 
  onClick?: () => void; 
  className?: string;
  disabled?: boolean;
  style?: React.CSSProperties;
}> = ({ card, hidden, onClick, className, disabled, style }) => {
  if (!card && !hidden) return <div className="w-16 h-24 md:w-24 md:h-36 rounded-lg border-2 border-dashed border-white/20" />;

  return (
    <div 
      onClick={!disabled ? onClick : undefined}
      style={style}
      className={`
        relative w-16 h-24 md:w-20 md:h-28 lg:w-24 lg:h-36 
        rounded-lg shadow-lg cursor-pointer transition-all duration-300
        ${hidden ? 'bg-red-800 border-2 border-white/50' : 'bg-white'}
        ${disabled ? 'opacity-50 cursor-not-allowed grayscale' : 'hover:-translate-y-2 active:scale-95'}
        ${className}
      `}
    >
      {hidden ? (
        <div className="w-full h-full flex items-center justify-center">
          <div className="w-12 h-20 md:w-16 md:h-24 border border-white/30 rounded flex items-center justify-center">
            <div className="text-white/20 text-4xl font-black">F</div>
          </div>
        </div>
      ) : (
        <div className="p-1 md:p-2 h-full flex flex-col justify-between" style={{ color: SUIT_COLORS[card!.suit] }}>
          <div className="text-sm md:text-lg font-bold leading-none">
            {card!.rank}<br />{SUIT_NAMES[card!.suit]}
          </div>
          <div className="text-3xl md:text-5xl self-center">
            {SUIT_NAMES[card!.suit]}
          </div>
          <div className="text-sm md:text-lg font-bold leading-none self-end rotate-180">
            {card!.rank}<br />{SUIT_NAMES[card!.suit]}
          </div>
        </div>
      )}
    </div>
  );
};

const FapFapApp: React.FC = () => {
  const [view, setView] = useState<'menu' | 'game' | 'tutorial'>('menu');
  const [players, setPlayers] = useState<Player[]>([]);
  const [currentPlayerIdx, setCurrentPlayerIdx] = useState(0);
  const [currentTrick, setCurrentTrick] = useState<Trick>({ plays: [] });
  const [tricksPlayed, setTricksPlayed] = useState<Trick[]>([]);
  const [gameState, setGameState] = useState<'idle' | 'playing' | 'roundEnd'>('idle');
  const [roundWinner, setRoundWinner] = useState<Player | null>(null);
  const [message, setMessage] = useState('Bienvenue à Fap Fap');
  const [lastTwoTricksWinners, setLastTwoTricksWinners] = useState<string[]>([]);
  const [winningCardId, setWinningCardId] = useState<string | null>(null);
  
  const [isMuted, setIsMuted] = useState(() => {
    const saved = localStorage.getItem('fapfap_muted');
    return saved ? JSON.parse(saved) : false;
  });

  useEffect(() => {
    localStorage.setItem('fapfap_muted', JSON.stringify(isMuted));
  }, [isMuted]);

  const bgMusicRef = useRef<HTMLAudioElement | null>(null);
  const sfxCardRef = useRef<HTMLAudioElement | null>(null);
  const sfxTrickWinRef = useRef<HTMLAudioElement | null>(null);
  const sfxRoundWinRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    bgMusicRef.current = new Audio(SOUNDS.bgMusic);
    bgMusicRef.current.loop = true;
    bgMusicRef.current.volume = 0.2;

    sfxCardRef.current = new Audio(SOUNDS.cardPlay);
    sfxTrickWinRef.current = new Audio(SOUNDS.trickWin);
    sfxRoundWinRef.current = new Audio(SOUNDS.roundWin);

    return () => {
      bgMusicRef.current?.pause();
      bgMusicRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (bgMusicRef.current) {
      if (isMuted) bgMusicRef.current.pause();
      else if (view !== 'tutorial') bgMusicRef.current.play().catch(() => {});
    }
  }, [isMuted, view]);

  const playSFX = (type: 'card' | 'trick' | 'round') => {
    if (isMuted) return;
    let audio: HTMLAudioElement | null = null;
    if (type === 'card') audio = sfxCardRef.current;
    if (type === 'trick') audio = sfxTrickWinRef.current;
    if (type === 'round') audio = sfxRoundWinRef.current;

    if (audio) {
      audio.currentTime = 0;
      audio.play().catch(() => {});
    }
  };

  const handleCallCouleur = useCallback((playerId: string) => {
    const caller = players.find(p => p.id === playerId);
    if (!caller) return;

    playSFX('round');
    setMessage(`COULEUR ! ${caller.name} gagne immédiatement ! 🔥`);
    setPlayers(prev => prev.map(p => p.id === caller.id ? { ...p, score: p.score + 1 } : p));
    setRoundWinner(caller);
    setGameState('roundEnd');
  }, [players]);

  const startNewGame = useCallback((numPlayers: number = 4) => {
    if (bgMusicRef.current && !isMuted) {
        bgMusicRef.current.play().catch(() => {});
    }

    const deck = [...createDeck()].sort(() => Math.random() - 0.5);
    const newPlayers: Player[] = [
      { id: 'player', name: 'Moi', hand: [], score: 0, isAI: false, avatar: '👤' },
      ...Array.from({ length: numPlayers - 1 }).map((_, i) => ({
        id: `ai-${i}`,
        name: `Joueur ${i + 2}`,
        hand: [],
        score: 0,
        isAI: true,
        avatar: ['🦁', '🐆', '🐘', '🦒'][i]
      }))
    ];

    newPlayers.forEach(p => {
      p.hand = deck.splice(0, 5).sort((a, b) => b.value - a.value);
    });

    setPlayers(newPlayers);
    setCurrentPlayerIdx(0);
    setCurrentTrick({ plays: [] });
    setTricksPlayed([]);
    setGameState('playing');
    setMessage('À vous de jouer ! Le dernier pli compte.');
    setLastTwoTricksWinners([]);
    setWinningCardId(null);
    setView('game');

    // AI auto-check for Couleur at start
    newPlayers.forEach(p => {
      if (p.isAI && hasCouleur(p.hand)) {
        setTimeout(() => handleCallCouleur(p.id), 1500);
      }
    });
  }, [isMuted, handleCallCouleur]);

  const resolveTrick = useCallback(() => {
    if (currentTrick.plays.length !== players.length) return;

    const leadSuit = currentTrick.leadSuit!;
    let winnerIdx = -1;
    let highestVal = -1;
    let winnerCardId: string | null = null;

    currentTrick.plays.forEach((play) => {
      if (play.card.suit === leadSuit && play.card.value > highestVal) {
        highestVal = play.card.value;
        winnerIdx = players.findIndex(p => p.id === play.playerId);
        winnerCardId = play.card.id;
      }
    });

    const winner = players[winnerIdx];
    if (!winner) return;

    const newTricksPlayed = [...tricksPlayed, { ...currentTrick, winnerId: winner.id }];
    const newLastTwo = [...lastTwoTricksWinners, winner.id].slice(-2);

    // Highight the winning card
    setWinningCardId(winnerCardId);

    setTimeout(() => {
      setWinningCardId(null);
      if (newTricksPlayed.length === 5) {
        playSFX('round');
        let points = 1;
        const lastPlay = currentTrick.plays.find(p => p.playerId === winner.id);
        const lastCard = lastPlay ? lastPlay.card : null;
        
        if (lastCard && lastCard.rank === '3') {
          points = 2;
          const trick4 = newTricksPlayed[3];
          const trick4WinnerId = trick4.winnerId;
          const trick4WinnerPlay = trick4.plays.find(p => p.playerId === trick4WinnerId);
          const trick4WinnerCard = trick4WinnerPlay ? trick4WinnerPlay.card : null;
          
          if (trick4WinnerId === winner.id && trick4WinnerCard?.rank === '3') {
            points = 4;
            setMessage('FAP FAP! DOUBLE 3! 🔥');
          } else {
            setMessage('Gagné avec un 3! Points doublés! 🌟');
          }
        } else {
          setMessage(`${winner.name} gagne la manche!`);
        }

        setPlayers(prev => prev.map(p => p.id === winner.id ? { ...p, score: p.score + points } : p));
        setRoundWinner(winner);
        setGameState('roundEnd');
      } else {
        playSFX('trick');
        setTricksPlayed(newTricksPlayed);
        setLastTwoTricksWinners(newLastTwo);
        setCurrentTrick({ plays: [] });
        setCurrentPlayerIdx(winnerIdx);
        
        if (newTricksPlayed.length === 4) {
          setMessage('DERNIER PLI ! Tout se joue ici.');
        } else {
          setMessage(`${winner.name} mène le pli.`);
        }
      }
    }, 1200);
  }, [currentTrick, players, tricksPlayed, lastTwoTricksWinners]);

  const playCard = useCallback((playerId: string, card: Card) => {
    playSFX('card');
    setPlayers(prev => prev.map(p => 
      p.id === playerId ? { ...p, hand: p.hand.filter(c => c.id !== card.id) } : p
    ));

    setCurrentTrick(prev => {
      const isLead = prev.plays.length === 0;
      return {
        leadSuit: isLead ? card.suit : prev.leadSuit,
        plays: [...prev.plays, { playerId, card }]
      };
    });

    setCurrentPlayerIdx(prev => (prev + 1) % players.length);
  }, [players.length]);

  // REFINED AI STRATEGY
  useEffect(() => {
    const aiPlayer = players[currentPlayerIdx];
    if (gameState === 'playing' && aiPlayer?.isAI && currentTrick.plays.length < players.length) {
      const timer = setTimeout(() => {
        // Double check state inside timeout to prevent stale updates or crashes
        if (gameState !== 'playing' || players[currentPlayerIdx]?.id !== aiPlayer.id) return;

        let cardToPlay: Card;
        const leadSuit = currentTrick.leadSuit;
        const isLastTrick = tricksPlayed.length === 4;

        // 1. Identify valid cards (must follow suit if possible)
        const validCards = leadSuit 
          ? aiPlayer.hand.filter(c => c.suit === leadSuit) 
          : aiPlayer.hand;

        const hasSuit = leadSuit && validCards.length > 0;

        if (isLastTrick) {
          // STRATEGY FOR LAST TRICK: Try to win!
          if (hasSuit) {
            // Must follow. Play highest card of lead suit to win.
            cardToPlay = [...validCards].sort((a, b) => b.value - a.value)[0];
          } else if (!leadSuit) {
            // AI is leading the last trick. Play highest card overall.
            cardToPlay = [...aiPlayer.hand].sort((a, b) => b.value - a.value)[0];
          } else {
            // Cannot follow suit on last trick. Play anything (usually lowest).
            cardToPlay = [...aiPlayer.hand].sort((a, b) => a.value - b.value)[0];
          }
        } else {
          // STRATEGY FOR TRICKS 1-4: Conserve resources, save high cards and 3s.
          if (hasSuit) {
            // Must follow. Play lowest card that ISN'T a '3' if possible.
            const nonThrees = validCards.filter(c => c.rank !== '3');
            if (nonThrees.length > 0) {
              cardToPlay = nonThrees.sort((a, b) => a.value - b.value)[0];
            } else {
              cardToPlay = validCards.sort((a, b) => a.value - b.value)[0];
            }
          } else if (leadSuit) {
            // Cannot follow (Pisser). Discard lowest card, avoiding '3's.
            const nonThrees = aiPlayer.hand.filter(c => c.rank !== '3');
            if (nonThrees.length > 0) {
              cardToPlay = nonThrees.sort((a, b) => a.value - b.value)[0];
            } else {
              cardToPlay = aiPlayer.hand.sort((a, b) => a.value - b.value)[0];
            }
          } else {
            // AI is leading tricks 1-4. Lead a medium-low card, avoid leading '3'.
            const nonThrees = aiPlayer.hand.filter(c => c.rank !== '3');
            if (nonThrees.length > 0) {
              // Lead lowest non-three
              cardToPlay = nonThrees.sort((a, b) => a.value - b.value)[0];
            } else {
              cardToPlay = aiPlayer.hand.sort((a, b) => a.value - b.value)[0];
            }
          }
        }

        if (cardToPlay) {
          playCard(aiPlayer.id, cardToPlay);
        }
      }, 1000); 
      return () => clearTimeout(timer);
    }
  }, [currentPlayerIdx, gameState, currentTrick, players, tricksPlayed.length, playCard]);

  useEffect(() => {
    if (players.length > 0 && currentTrick.plays.length === players.length) {
      resolveTrick();
    }
  }, [currentTrick.plays.length, players.length, resolveTrick]);

  const handleUserPlay = (card: Card) => {
    const activePlayer = players[currentPlayerIdx];
    if (!activePlayer || gameState !== 'playing' || activePlayer.isAI) return;

    const leadSuit = currentTrick.leadSuit;
    if (leadSuit && card.suit !== leadSuit) {
      const hasSuit = activePlayer.hand.some(c => c.suit === leadSuit);
      if (hasSuit) {
        setMessage('Vous devez suivre la couleur !');
        return;
      }
    }

    playCard(activePlayer.id, card);
  };

  const nextRound = () => {
    const deck = [...createDeck()].sort(() => Math.random() - 0.5);
    const newPlayers = players.map(p => ({
      ...p,
      hand: deck.splice(0, 5).sort((a, b) => b.value - a.value)
    }));
    
    setPlayers(newPlayers);
    setTricksPlayed([]);
    setCurrentTrick({ plays: [] });
    setCurrentPlayerIdx(0);
    setGameState('playing');
    setRoundWinner(null);
    setWinningCardId(null);
    setMessage('Nouvelle manche !');

    // AI auto-check for Couleur at start of new round
    newPlayers.forEach(p => {
      if (p.isAI && hasCouleur(p.hand)) {
        setTimeout(() => handleCallCouleur(p.id), 1500);
      }
    });
  };

  const getPlayerPosition = (index: number) => {
    const positions = [
      'bottom-4 left-1/2 -translate-x-1/2',
      'left-4 top-1/2 -translate-y-1/2',
      'top-4 left-1/2 -translate-x-1/2',
      'right-4 top-1/2 -translate-y-1/2',
      'bottom-24 left-1/4'
    ];
    return positions[index % positions.length];
  };

  const getPlayedCardPos = (index: number) => {
    const positions = [
      'bottom-32 left-1/2 -translate-x-1/2',
      'left-32 top-1/2 -translate-y-1/2',
      'top-32 left-1/2 -translate-x-1/2',
      'right-32 top-1/2 -translate-y-1/2',
    ];
    return positions[index % positions.length];
  };

  const userPlayer = players.find(p => !p.isAI);
  const userHasCouleur = userPlayer ? hasCouleur(userPlayer.hand) : false;

  if (view === 'menu') {
    return (
      <div className="min-h-screen bg-green-900 flex flex-col items-center justify-center p-6 text-white text-center relative overflow-hidden">
        <div className="absolute top-6 right-6 z-50">
          <button 
            onClick={() => setIsMuted(!isMuted)} 
            className="w-12 h-12 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded-full transition-all border border-white/20 text-white"
            title={isMuted ? "Activer le son" : "Couper le son"}
          >
            {isMuted ? <VolumeX size={24} /> : <Volume2 size={24} />}
          </button>
        </div>

        <div className="mb-12">
          <h1 className="text-6xl font-black mb-2 tracking-tighter italic">FAP FAP</h1>
          <p className="text-green-200 opacity-80 uppercase tracking-widest text-sm">Jeu Traditionnel Camerounais</p>
        </div>
        <div className="w-full max-w-xs space-y-4">
          <button onClick={() => startNewGame(4)} className="w-full bg-yellow-500 hover:bg-yellow-400 text-green-900 font-bold py-4 px-6 rounded-xl flex items-center justify-center gap-3 transition-transform active:scale-95 shadow-lg">
            <Play size={24} fill="currentColor" /> JOUER MAINTENANT
          </button>
          <button onClick={() => setView('tutorial')} className="w-full bg-white/10 hover:bg-white/20 border border-white/20 font-bold py-4 px-6 rounded-xl flex items-center justify-center gap-3 transition-colors">
            <Info size={24} /> COMMENT JOUER
          </button>
          <div className="grid grid-cols-2 gap-3 pt-4">
             <button className="bg-white/5 hover:bg-white/10 p-4 rounded-xl flex flex-col items-center gap-1">
               <Users size={20} /> <span className="text-xs uppercase">Amis</span>
             </button>
             <button className="bg-white/5 hover:bg-white/10 p-4 rounded-xl flex flex-col items-center gap-1">
               <Settings size={20} /> <span className="text-xs uppercase">Options</span>
             </button>
          </div>
        </div>
        <div className="mt-12 text-xs text-green-400/50">Inspiré par l'Agram • Sans Argent Réel • Version 1.0</div>
      </div>
    );
  }

  if (view === 'tutorial') {
    return (
      <div className="min-h-screen bg-zinc-900 text-white p-6 md:p-12 overflow-y-auto relative">
        <button onClick={() => { setView('menu'); if(!isMuted) bgMusicRef.current?.play().catch(()=>{}); }} className="mb-8 flex items-center gap-2 text-zinc-400 hover:text-white transition-colors">
          <ChevronLeft /> Retour
        </button>
        
        <div className="absolute top-6 right-6">
          <button onClick={() => setIsMuted(!isMuted)} className="text-zinc-500 hover:text-white transition-colors">
            {isMuted ? <VolumeX size={24} /> : <Volume2 size={24} />}
          </button>
        </div>

        <div className="max-w-2xl mx-auto space-y-12">
          <section>
            <h2 className="text-4xl font-bold mb-4 text-yellow-500 italic">C'est quoi le Fap Fap ?</h2>
            <p className="text-zinc-300 leading-relaxed text-lg">Le Fap Fap est un jeu de levées originaire du Cameroun. L'unique objectif est de gagner le <strong>cinquième et dernier pli</strong>.</p>
          </section>
          <section className="bg-white/5 p-6 rounded-2xl border border-white/10">
            <h3 className="text-xl font-bold mb-4 flex items-center gap-2"><Trophy size={20} className="text-yellow-500" /> Les Règles d'Or</h3>
            <ul className="space-y-4 text-zinc-300">
              <li className="flex gap-3"><span className="bg-green-600 text-white w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-sm">1</span><span>On doit toujours <strong>fournir la couleur</strong> demandée.</span></li>
              <li className="flex gap-3"><span className="bg-green-600 text-white w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-sm">2</span><span>Il n'y a pas d'atout. La plus forte carte gagne le pli.</span></li>
              <li className="flex gap-3"><span className="bg-green-600 text-white w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-sm">3</span><span>Seul le <strong>5ème pli</strong> compte pour le score.</span></li>
              <li className="flex gap-3"><span className="bg-purple-600 text-white w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-sm">4</span><span><strong>Couleur :</strong> Si vous avez 5 cartes de la même suite, vous gagnez immédiatement la manche.</span></li>
            </ul>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen bg-emerald-950 overflow-hidden relative flex flex-col font-sans select-none">
      <div className="bg-black/40 p-3 px-6 flex justify-between items-center z-50">
        <div className="flex items-center gap-4">
          <button onClick={() => setView('menu')} className="text-white/60 hover:text-white transition-colors">
            <Home size={24} />
          </button>
          <div className="text-white font-bold tracking-tight italic text-xl">FAP FAP</div>
        </div>
        <div className="flex items-center gap-6">
          <div className="text-white flex items-center gap-2 bg-emerald-900/50 p-1 px-3 rounded-full border border-white/5">
            <span className="text-xs text-white/50 uppercase font-black">Plis</span>
            <div className="flex gap-1">
              {[...Array(5)].map((_, i) => (
                <div key={i} className={`w-3 h-3 rounded-sm transform rotate-45 border border-white/20 transition-all ${i < tricksPlayed.length ? 'bg-yellow-500 shadow-[0_0_8px_rgba(234,179,8,0.8)] border-yellow-400' : 'bg-white/10'}`} />
              ))}
            </div>
            {tricksPlayed.length === 4 && (
              <span className="ml-2 text-[10px] text-yellow-400 animate-pulse font-black uppercase">Final !</span>
            )}
          </div>
          <button onClick={() => setIsMuted(!isMuted)} className="text-white/50 hover:text-white transition-colors" title={isMuted ? "Activer le son" : "Couper le son"}>
            {isMuted ? <VolumeX size={24} /> : <Volume2 size={24} />}
          </button>
        </div>
      </div>

      <div className="flex-grow relative overflow-hidden flex items-center justify-center p-4">
        <div className="absolute inset-0 m-4 md:m-12 border-[12px] border-emerald-900 rounded-[60px] md:rounded-[120px] bg-emerald-800/50 shadow-inner flex items-center justify-center">
          <div className="w-1/2 h-1/2 border-2 border-emerald-700/30 rounded-full flex items-center justify-center">
            <div className="text-emerald-700/20 text-8xl md:text-9xl font-black italic select-none">FAP</div>
          </div>
        </div>

        {players.map((p, i) => (
          <div key={p.id} className={`absolute flex flex-col items-center gap-2 ${getPlayerPosition(i)}`}>
            <div className={`flex items-center gap-2 bg-black/60 p-2 px-4 rounded-full border transition-colors ${currentPlayerIdx === i ? 'border-yellow-500 shadow-[0_0_15px_rgba(234,179,8,0.5)]' : 'border-white/10'}`}>
              <div className="text-2xl">{p.avatar}</div>
              <div className="flex flex-col">
                <span className="text-white text-xs font-bold whitespace-nowrap">{p.name}</span>
                <span className="text-yellow-500 text-[10px] font-black">{p.score} PTS</span>
              </div>
            </div>
            {p.isAI && (
              <div className="flex -space-x-8 mt-2 opacity-80 scale-75">
                {p.hand.map((_, idx) => (
                  <CardView key={idx} hidden className="scale-75 origin-bottom" />
                ))}
              </div>
            )}
          </div>
        ))}

        <div className="absolute inset-0 pointer-events-none z-20">
          {currentTrick.plays.map((play, i) => {
             const pIdx = players.findIndex(p => p.id === play.playerId);
             if (pIdx === -1) return null;
             const isWinning = winningCardId === play.card.id;
             return (
               <div key={play.card.id} className={`absolute transition-all duration-500 ease-out ${getPlayedCardPos(pIdx)} transform rotate-${(i * 15) % 360}`}>
                 <CardView 
                    card={play.card} 
                    className={`shadow-2xl scale-110 transition-all duration-300 ${isWinning ? 'ring-4 ring-yellow-400 shadow-[0_0_30px_rgba(234,179,8,0.9)] scale-125 z-50' : ''}`} 
                  />
                 <div className={`absolute -top-8 left-1/2 -translate-x-1/2 bg-black/50 p-1 px-2 rounded-md text-[10px] text-white whitespace-nowrap border border-white/10 ${isWinning ? 'bg-yellow-500 text-emerald-950 font-black' : ''}`}>
                    {players[pIdx].name}
                 </div>
               </div>
             );
          })}
        </div>

        <div className="absolute top-24 left-1/2 -translate-x-1/2 z-40">
           <div className={`
             ${tricksPlayed.length === 4 ? 'bg-red-600 border-2 border-yellow-400 scale-125' : 'bg-yellow-500'} 
             text-emerald-950 font-black px-8 py-3 rounded-full shadow-2xl animate-bounce whitespace-nowrap flex items-center gap-2 transition-all duration-500
           `}>
              {tricksPlayed.length === 4 && <AlertCircle size={20} />}
              {message}
           </div>
        </div>

        {gameState === 'roundEnd' && (
          <div className="absolute inset-0 bg-black/80 z-[100] flex flex-col items-center justify-center p-8 backdrop-blur-sm">
            <div className="bg-zinc-900 border-2 border-yellow-500 p-8 rounded-3xl w-full max-w-sm text-center shadow-[0_0_50px_rgba(234,179,8,0.3)] animate-in zoom-in duration-300">
               <div className="text-6xl mb-4">🏆</div>
               <h2 className="text-3xl font-black text-white italic mb-2 uppercase tracking-tighter">Résultat</h2>
               <p className="text-yellow-500 font-bold text-xl mb-6">Victoire de {roundWinner?.name || 'Inconnu'}</p>
               <div className="space-y-2 mb-8">
                 {players.map(p => (
                   <div key={p.id} className="flex justify-between items-center text-zinc-400 bg-white/5 p-3 rounded-xl border border-white/5">
                      <span className="flex items-center gap-2">{p.avatar} {p.name}</span>
                      <span className="font-bold text-white">{p.score} <span className="text-[10px] text-zinc-500 uppercase">Total</span></span>
                   </div>
                 ))}
               </div>
               <button onClick={nextRound} className="w-full bg-yellow-500 hover:bg-yellow-400 text-emerald-900 font-bold py-4 rounded-xl flex items-center justify-center gap-2 transition-transform active:scale-95 shadow-lg">
                 <RefreshCw size={20} /> MANCHE SUIVANTE
               </button>
            </div>
          </div>
        )}
      </div>

      <div className="h-48 md:h-64 bg-black/20 backdrop-blur-md relative z-30 p-4 border-t border-white/10 flex flex-col items-center justify-end pb-8">
        
        {/* Couleur Button for User */}
        {userHasCouleur && gameState === 'playing' && (
           <div className="absolute -top-16 left-1/2 -translate-x-1/2 animate-in zoom-in">
             <button 
               onClick={() => userPlayer && handleCallCouleur(userPlayer.id)}
               className="bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black py-3 px-8 rounded-full shadow-[0_0_20px_rgba(139,92,246,0.6)] flex items-center gap-2 border-2 border-white/20 transition-all hover:scale-105 active:scale-95"
             >
               <Sparkles size={20} fill="currentColor" /> COULEUR !
             </button>
           </div>
        )}

        <div className="flex items-center gap-2 mb-4">
          <div className="h-[1px] w-8 bg-white/20"></div>
          <div className="text-white/40 text-[10px] uppercase tracking-widest font-black">Votre Main</div>
          <div className="h-[1px] w-8 bg-white/20"></div>
        </div>
        <div className="flex -space-x-8 md:-space-x-10 items-end justify-center">
          {userPlayer?.hand.map((card, idx, arr) => (
            <CardView 
              key={card.id} 
              card={card} 
              onClick={() => handleUserPlay(card)}
              disabled={currentPlayerIdx !== 0 || gameState !== 'playing'}
              className="origin-bottom hover:z-50 hover:scale-110"
              style={{
                transform: `rotate(${(idx - (arr.length - 1) / 2) * 8}deg) translateY(${Math.abs(idx - (arr.length - 1) / 2) * 5}px)`
              }}
            />
          ))}
        </div>
      </div>

      <style>{`
        @keyframes zoom-in { from { opacity: 0; transform: scale(0.9); } to { opacity: 1; transform: scale(1); } }
        .animate-in { animation: zoom-in 0.3s cubic-bezier(0.16, 1, 0.3, 1); }
      `}</style>
    </div>
  );
};

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(<FapFapApp />);
}
