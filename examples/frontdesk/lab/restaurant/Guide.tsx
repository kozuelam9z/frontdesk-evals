import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, ChevronRight, LayoutGrid, Mic, Pause, Play } from "lucide-react";
import { Mark } from "../../ui/Art";
import { warmup } from "./pair";
import { sampleClip, sampleTranscript } from "./sampleReplay";

export const activities = [
  { id: "sample", title: "Project sample", description: "Compare one spoken request with the same words in writing." },
  { id: "llm", title: "Real model comparison", description: "See how GPT and Claude handled the same booking." },
  { id: "failures", title: "Failure analysis", description: "Find the first mistake in a call and see what went wrong." },
  { id: "grader", title: "Check the grader", description: "Score a call yourself, then compare with the automatic score." },
  { id: "metrics", title: "Evaluation metrics", description: "Check whether a completed booking also followed the rules." },
  { id: "reliability", title: "Repeatability", description: "See how often a model gets the same request right." },
  { id: "regression", title: "Regression checks", description: "Try a change that improves the total but breaks one case." },
] as const;

type Activity = typeof activities[number]["id"];
const number = (i: number) => String(i + 1).padStart(2, "0");

export function ActivityHeader({ current }: { current: Activity | "voice" }) {
  const index = activities.findIndex((a) => a.id === current);
  return <header className="activityHeader">
    <div className="brand"><Mark />Frontdesk
      <span>{index < 0 ? "Voice exercise" : number(index) + " / " + activities[index].title}</span>
    </div>
    <a className="flat" href="?view=guide"><LayoutGrid size={16} />All activities</a>
  </header>;
}

export function ActivityNav({ current }: { current: Activity }) {
  const i = activities.findIndex((a) => a.id === current);
  const previous = activities[i - 1], next = activities[i + 1];
  return <nav className="activityNav" aria-label="Activity navigation">
    <a href={previous ? "?view=" + previous.id : "?view=guide"}>
      <ArrowLeft size={16} />{previous?.title ?? "All activities"}
    </a>
    <a href={next ? "?view=" + next.id : "?view=guide"}>
      {next ? "Next · " + next.title : "Back to all activities"}<ArrowRight size={16} />
    </a>
  </nav>;
}

// Heights follow the RMS amplitude of 62 equal windows of the bundled R01 clip.
const wave = [4,4,4,4,4,4,4,4,11,20,30,43,32,20,25,23,11,7,31,31,28,21,21,12,12,11,15,19,18,18,13,
  17,23,25,23,20,20,27,28,12,18,24,12,13,17,15,14,10,8,6,5,4,4,4,4,4,4,4,4,4,4,4];

function Preview() {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [position, seek] = useState(0);
  const [failed, warn] = useState(false);
  useEffect(() => {
    const url = URL.createObjectURL(sampleClip().blob);
    audio.current!.src = url;
    return () => URL.revokeObjectURL(url);
  }, []);
  return <div className="samplePreview">
    <audio ref={audio} preload="metadata" onPlaying={() => setPlaying(true)}
      onPause={() => setPlaying(false)} onEnded={() => seek(0)}
      onTimeUpdate={({ currentTarget: a }) => seek(a.currentTime / a.duration)} />
    <button aria-label={playing ? "Pause sample" : "Play sample"} onClick={() => {
      const a = audio.current!;
      if (!a.paused) return a.pause();
      warn(false);
      a.play().catch(() => warn(true));
    }}>
      <span>{playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}</span>
      <svg viewBox="0 0 310 46" preserveAspectRatio="none" aria-hidden="true">
        {wave.map((h, i) => <rect key={i} x={i * 5} y={(46 - h) / 2} width={3} height={h}
          rx="1.5" fill={i / wave.length < position ? "currentColor" : "#8ac8b1"} />)}
      </svg>
      <time>0:0{Math.round(sampleTranscript.clipSeconds)}</time>
    </button>
    <blockquote>“{warmup.correction}”</blockquote>
    {failed && <small role="alert">Audio unavailable. You can still follow the transcript.</small>}
  </div>;
}

export function Guide() {
  return <div className="frame lesson activityGuide">
    <header>
      <div className="brand"><Mark />Frontdesk<span>Restaurant lab</span></div>
      <a href="?view=scenarios" className="flat"><BookOpen size={16} />Scenario library</a>
    </header>
    <main>
      <div className="intro">
        <h1>Test a voice receptionist</h1>
        <p>Start with one dinner reservation. Follow the activities in order or jump to the question you want to answer.</p>
      </div>
      <div className="guideLayout">
        <section className="guideSample">
          <div className="micro">01 &nbsp; / &nbsp; Start here</div>
          <h2>Will Ava book the right time?</h2>
          <p>Listen to the guest, choose what Ava should do next, then check the booking against the transcript.</p>
          <Preview />
          <a className="primary" href="?view=sample">Start the sample <ArrowRight size={17} /></a>
          <small>Synthetic voice · No microphone required</small>
        </section>
        <nav className="guideList" aria-label="Explore the other activities">
          {activities.slice(1).map((a, i) => <a href={"?view=" + a.id} key={a.id}>
            <span className="guideNumber">{number(i + 1)}</span>
            <span><b>{a.title}</b><small>{a.description}</small></span>
            <ChevronRight size={19} />
          </a>)}
        </nav>
      </div>
      <div className="voiceLink">
        <Mic size={17} /><a href="?view=voice">Try your own voice <ArrowRight size={15} /></a>
        <small>Recording and new transcriptions use the local lesson server.</small>
      </div>
    </main>
    <footer><span>Frontdesk · Connie Lam</span><span>Simulated bookings · Saved model conversations</span></footer>
  </div>;
}
