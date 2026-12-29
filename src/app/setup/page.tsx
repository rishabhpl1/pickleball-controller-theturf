"use client";
import { useRemote } from '@/components/remote-provider';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMockMatch } from '@/components/mock-provider';
import { Button } from '@/components/ui/button';
import { validateConfig, type Configuration } from '@/lib/mock-match';
export default function SetupPage(){return <Suspense fallback={<p>Loading setup...</p>}><SetupForm /></Suspense>;}
function SetupForm(){
 const newMatch=useSearchParams().get('new')==='1';
 const remote=useRemote();
 const {match,configure}=useMockMatch(); const [c,setC]=useState<Configuration>({...match,mode:'manual'}); const [custom,setCustom]=useState(![11,15,21].includes(match.pointsToWin)); const [error,setError]=useState(''); const router=useRouter();
 function field<K extends keyof Configuration>(key:K,value:Configuration[K]){setC({...c,[key]:value});}
 if(remote.id && !newMatch && (remote.scoring?.current.match || match.gameNumber!==1 || match.teams.a.score>0 || match.teams.b.score>0 || match.teams.a.gamesWon>0 || match.teams.b.gamesWon>0))return <section className="panel"><h1>Remote match setup</h1><p>Rules can be configured before the first point of a fresh remote match. Existing rules stay fixed for this match.</p></section>;
 return <div className="secondary-page"><div className="eyebrow">MATCH SETUP</div><h1>Set the stage.</h1><p className="page-intro">{remote.id&&!newMatch ? 'Confirm the rules for this fresh remote match. Android score fields remain compatible.' : 'Configure a new match. Starting replaces the current match and undo history.'}</p><form className="panel setup-form" onSubmit={e=>{e.preventDefault();if(!validateConfig(c)){setError('Complete all names and use a target from 1 to 999.');return;} if(window.confirm(remote.id && !newMatch ? 'Apply these rules to the remote match?' : 'Replace the current match and its history with a new match?')){configure(c,newMatch);router.push('/');}}}>
 <label>Tournament name<input required maxLength={80} value={c.tournament} onChange={e=>field('tournament',e.target.value)}/></label>
 <label>Match stage<input required maxLength={80} value={c.stage} onChange={e=>field('stage',e.target.value)}/></label>
 <label>Format<select value={c.format} onChange={e=>field('format',e.target.value as Configuration['format'])}><option value="singles">Singles</option><option value="doubles">Doubles</option></select></label>
 {(['a','b'] as const).map(id=><fieldset key={id}><legend>Team {id.toUpperCase()}</legend>{Array.from({length:c.format==='singles'?1:2},(_,i)=><label key={i}>Team {id.toUpperCase()} player {i+1}<input required maxLength={60} value={c.players[id][i]??''} onChange={e=>{const players=[...c.players[id]];players[i]=e.target.value;field('players',{...c.players,[id]:players});}}/></label>)}</fieldset>)}
 <label>Points to win<select aria-label="Points to win" value={custom?'custom':c.pointsToWin} onChange={e=>{setCustom(e.target.value==='custom');if(e.target.value!=='custom')field('pointsToWin',Number(e.target.value));}}><option>11</option><option>15</option><option>21</option><option value="custom">Custom</option></select></label>
 {custom&&<label>Custom target<input type="number" min={1} max={999} required value={c.pointsToWin} onChange={e=>field('pointsToWin',Number(e.target.value))}/></label>}
 <label>Win by<select aria-label="Win by" value={c.winBy} onChange={e=>field('winBy',Number(e.target.value) as 1|2)}><option>1</option><option>2</option></select></label>
 <label>Best of<select value={c.bestOf} onChange={e=>field('bestOf',Number(e.target.value) as 1|3|5)}><option>1</option><option>3</option><option>5</option></select></label>
 <label>Scoring system<select value={c.scoring} onChange={e=>field('scoring',e.target.value as Configuration['scoring'])}><option value="side-out">Side-out</option><option value="rally">Rally</option></select></label>
 <p className="footnote">Side-out awards points only to the serving team. Rally awards every rally and transfers serve to its winner, with one server per possession and no scoring freeze.</p>
 <label>First serving team<select value={c.firstServingTeam} onChange={e=>field('firstServingTeam',e.target.value as 'a'|'b')}><option value="a">Team A</option><option value="b">Team B</option></select></label>
 {error&&<p role="alert">{error}</p>}<Button type="submit" disabled={!!remote.id && remote.state!=='connected'}>{remote.id&&!newMatch?'Apply scoring rules':'Start new match'}</Button></form></div>;
}

