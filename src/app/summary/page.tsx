"use client";
import { useRemote } from '@/components/remote-provider';
import { useMockMatch } from '@/components/mock-provider';
import { MatchOperations } from '@/components/match-operations';
import { durationLabel, useClock } from '@/components/scoreboard-preview';
export default function SummaryPage(){
  const {match,overlay}=useMockMatch();const remote=useRemote();const now=useClock()+(remote.clockOffset??0);
  if(remote.id&&!remote.match)return <section className="panel"><h1>Match summary</h1><p role="status">{remote.error||remote.message}</p></section>;
  const known=!remote.id||!!remote.scoring?.current.match;
  return <div className="secondary-page"><h1>Match summary</h1>
    <p className="page-intro">{match.matchWinner?`${match.teams[match.matchWinner].players.join(" & ")} won the match`:remote.match?.status==='FINISHED'?'Match finished — winner unavailable':'Match in progress'}</p>
    <p>Duration: {durationLabel(overlay.startedAt,overlay.endedAt||now)}</p>
    <section className="panel"><h2>{match.tournament} · {match.stage}</h2><div className="summary-scores">{(['a','b'] as const).map(id=><div className={`team-${id}`} key={id}><h2>{match.teams[id].players.join(" & ")}</h2><strong>{match.teams[id].score}</strong><p>{match.teams[id].gamesWon} games won</p></div>)}</div>
      <h2>Previous game scores</h2>{!known?<p>Game history is unavailable for this legacy match.</p>:match.completed.length?match.completed.map(g=><p key={g.number}>Game {g.number}: {g.a}–{g.b} · {match.teams[g.winner].players.join(" & ")}</p>):<p>No completed games yet.</p>}
    </section><MatchOperations />
  </div>;
}
