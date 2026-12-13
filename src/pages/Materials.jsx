import React from 'react';
import { BookOpen, Download, FileText, Presentation, Users, Cpu, ArrowRight, Accessibility } from 'lucide-react';
import { COURSES } from '../data/materials.js';
import { href } from '../lib/router.js';
import { CtTable } from '../components/CtElements.jsx';
import { TH_NOTE, TH_REFS } from '../lib/thinking.js';

function FileRow({ item }) {
  const I = item.ext === 'pdf' ? FileText : Presentation;
  const easy = item.kind === '쉬운 활동지';
  return (
    <a href={item.url} download={`${item.name}.${item.ext}`} className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 hover:border-lime-400 hover:shadow-md transition">
      <span className={`grid place-items-center w-10 h-10 rounded-xl shrink-0 ${easy ? 'bg-violet-100 text-slate-500' : item.ext === 'pdf' ? 'bg-sky-100 text-sky-600' : 'bg-lime-100 text-lime-700'}`}>{easy ? <Accessibility className="w-5 h-5" /> : <I className="w-5 h-5" />}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-extrabold text-slate-500">{item.note || item.kind} · {item.ext.toUpperCase()}</span>
        <span className="block font-bold text-slate-800 leading-snug break-keep">{item.name.replace(/^[0-9-]+차시_/, '').replace(/_/g, ' ')}</span>
      </span>
      <Download className="w-4 h-4 text-slate-300 group-hover:text-lime-600 shrink-0" />
    </a>
  );
}

export default function Materials() {
  return (
    <div className="space-y-12">
      <section className="hero rounded-[36px] p-8 md:p-14">
        <div className="relative max-w-3xl">
          <span className="chip glass-dark text-lime-200 border-white/15"><BookOpen className="w-3.5 h-3.5" /> 학교자율시간 17차시 자료</span>
          <h1 className="mt-5 text-4xl md:text-6xl font-black tracking-tight leading-[1.05]">AI 피지컬 넛지<br /><span className="gradient-text">스타트업 프로젝트</span></h1>
          <p className="mt-5 text-slate-300 text-lg leading-relaxed break-keep">학생들이 모둠별로 스타트업을 꾸려 우리 반과 동네의 문제를 찾고 제품으로 해결합니다. 수업 PPT, 지도안, 활동지를 차시별로 내려받아 바로 쓰실 수 있습니다.</p>
          <p className="mt-3 text-slate-500 text-sm break-keep">넛지(Nudge): 잔소리 대신, 스스로 좋은 선택을 하게 돕는 작은 힌트</p>
          <div className="mt-6 flex flex-wrap gap-2">
            {COURSES.map((c) => <a key={c.key} href={`#${c.key}`} onClick={(e) => { e.preventDefault(); document.getElementById(c.key)?.scrollIntoView({ behavior: 'smooth' }); }} className="btn btn-glass text-sm">{c.no} · {c.title} <ArrowRight className="w-4 h-4" /></a>)}
          </div>
        </div>
      </section>

      <section id="thinking" className="scroll-mt-24">
        <span className="eyebrow">수업 설계의 눈</span>
        <h2 className="text-3xl md:text-4xl font-black tracking-tight mt-2">코드 커넥트 사고 지도</h2>
        <p className="mt-3 text-slate-600 leading-relaxed max-w-3xl break-keep">AI가 블록을 짜 주는 시대에 아이는 무엇을 배울까요. 피지컬 AI는 감지하고, 판단하고, 움직입니다. 코드 커넥트는 조립도를 읽어 그 흐름에서 어떤 사고가 쓰였는지 보여 줍니다. 칸을 누르면 뜻과 수업에서 물어볼 질문이 나와요.</p>
        <div className="mt-6"><CtTable /></div>
        <p className="mt-4 text-xs text-slate-500 break-keep">{TH_NOTE} 조립도의 블록만 보고 가려낼 수 있는 열아홉 가지를 네 영역으로 묶었습니다. 참고한 연구: {TH_REFS}</p>
      </section>

      {COURSES.map((c) => (
        <section key={c.key} id={c.key} className="scroll-mt-24">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <span className="eyebrow">{c.no} · {c.hours}</span>
              <h2 className="text-3xl md:text-4xl font-black tracking-tight mt-2">{c.title}</h2>
            </div>
            <span className="chip"><Cpu className="w-3.5 h-3.5" /> {c.device}</span>
            <span className="chip">{c.topic}</span>
          </div>
          <p className="mt-3 text-slate-600 leading-relaxed max-w-3xl break-keep">{c.desc}</p>
          <div className="grid lg:grid-cols-2 gap-6 mt-6">
            <div className="card p-5">
              <h3 className="font-black text-lg flex items-center gap-2"><Presentation className="w-5 h-5 text-lime-600" /> 차시별 수업 PPT</h3>
              <div className="mt-4 grid gap-2.5">{c.lessons.map((it) => <FileRow key={it.url} item={it} />)}</div>
            </div>
            <div className="card p-5">
              <h3 className="font-black text-lg flex items-center gap-2"><FileText className="w-5 h-5 text-sky-600" /> 지도안과 활동지</h3>
              <div className="mt-4 grid gap-2.5">{c.docs.map((it) => <FileRow key={it.url} item={it} />)}</div>
              <p className="mt-4 text-xs text-slate-500 flex items-start gap-1.5 break-keep"><Users className="w-4 h-4 shrink-0 mt-0.5" /> 공동개발: {c.devs}</p>
            </div>
          </div>
        </section>
      ))}

      <section className="card p-6 md:p-8 flex flex-wrap items-center gap-4">
        <div className="flex-1 min-w-[16rem]">
          <h3 className="font-black text-xl">수업에서 막히면 코드 커넥트로</h3>
          <p className="text-slate-600 mt-1 break-keep">교구를 고르고 아이디어를 한 줄 적으면 기초·기본·심화 블록 조립도가 나옵니다.</p>
        </div>
        <a href={href('/connect')} className="btn btn-primary"><Cpu className="w-4 h-4" /> 코드 커넥트 시작</a>
      </section>
      <p className="text-xs text-slate-500 break-keep">서울특별시교육청 AI·정보교육 연구회 · 초등 AI·피지컬컴퓨팅융합교육연구회 개발 자료입니다. 수업 목적으로 자유롭게 쓰시되, 다시 배포할 때는 출처를 밝혀 주세요.</p>
    </div>
  );
}
