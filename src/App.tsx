/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Settings2, Play, Square } from 'lucide-react';

export default function App() {
  const [vocalAmount, setVocalAmount] = useState(0);
  const [satAmount, setSatAmount] = useState(0.0);
  const [compAmount, setCompAmount] = useState(0.0);
  const [eqAmount, setEqAmount] = useState(0.0);
  const [lowCutAmount, setLowCutAmount] = useState(0.0);
  const [lowShelfAmount, setLowShelfAmount] = useState(0.0);
  
  const [lowCutFreqPos, setLowCutFreqPos] = useState(0.1706); // 65 Hz
  const [lowShelfFreqPos, setLowShelfFreqPos] = useState(0.3181); // 180 Hz
  const [airEqFreqPos, setAirEqFreqPos] = useState(0.8257); // ~6 kHz

  const [warmAmount, setWarmAmount] = useState(0.0);
  const [compIsDigital, setCompIsDigital] = useState(false);

  const [tuneKeyIdx, setTuneKeyIdx] = useState(0);
  const [tuneScaleIdx, setTuneScaleIdx] = useState(0);
  const [retuneSpeed, setRetuneSpeed] = useState(0.5);

  const [gateThreshold, setGateThreshold] = useState(0.0);
  const [gateRelease, setGateRelease] = useState(0.5);

  const [isPlaying, setIsPlaying] = useState(false);

  const keys = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const scales = ['Major', 'Minor'];

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const timeRef = useRef<number>(0);
  const inputLevelRef = useRef<number>(0);

  const handlePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    currentValue: number,
    onChange: (val: number) => void,
    sensitivity: number = 0.0025
  ) => {
    e.preventDefault();
    const target = e.currentTarget;
    const pointerId = e.pointerId;

    // Capture the pointer to ensure events are tracked even when mouse leaves window
    target.setPointerCapture(pointerId);

    const startY = e.clientY;
    const startValue = currentValue;

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const deltaY = startY - moveEvent.clientY;
      const currentSensitivity = moveEvent.shiftKey ? sensitivity * 0.2 : sensitivity;
      const rawValue = startValue + deltaY * currentSensitivity;
      
      // 0.1% (0.001 step) 단위로 스냅
      const step = 0.001;
      let newValue = Math.round(rawValue / step) * step;
      newValue = Math.max(0, Math.min(1, newValue));
      
      onChange(newValue);
    };

    const handlePointerUp = () => {
      target.releasePointerCapture(pointerId);
      target.removeEventListener('pointermove', handlePointerMove);
      target.removeEventListener('pointerup', handlePointerUp);
      target.removeEventListener('pointercancel', handlePointerUp);
    };

    target.addEventListener('pointermove', handlePointerMove);
    target.addEventListener('pointerup', handlePointerUp);
    target.addEventListener('pointercancel', handlePointerUp);
  };

  const handleWheel = (
    e: React.WheelEvent<HTMLDivElement>,
    currentValue: number,
    onChange: (val: number) => void
  ) => {
    const currentSensitivity = e.shiftKey ? 0.0001 : 0.0005;
    const rawValue = currentValue - e.deltaY * currentSensitivity;
    
    // 0.1% (0.001 step) 단위로 스냅
    const step = 0.001;
    let newValue = Math.round(rawValue / step) * step;
    newValue = Math.max(0, Math.min(1, newValue));
    
    onChange(newValue);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;

    const draw = () => {
      timeRef.current += 0.03;
      const time = timeRef.current;
      
      // Smoothly ramp input level up/down based on isPlaying state
      const targetLevel = isPlaying ? 1.0 : 0.0;
      inputLevelRef.current += (targetLevel - inputLevelRef.current) * 0.1;
      const currentInput = inputLevelRef.current;

      const width = canvas.width;
      const height = canvas.height;
      const centerY = height / 2;

      ctx.fillStyle = '#0a0a0c';
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = 'rgba(45, 47, 54, 0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < width; i += width / 8) { ctx.moveTo(i, 0); ctx.lineTo(i, height); }
      for (let i = 0; i < height; i += height / 6) { ctx.moveTo(0, i); ctx.lineTo(width, i); }
      ctx.stroke();
      
      ctx.strokeStyle = 'rgba(92, 95, 102, 0.6)';
      ctx.beginPath();
      ctx.moveTo(0, centerY);
      ctx.lineTo(width, centerY);
      ctx.stroke();

      const effectiveDrive = vocalAmount * satAmount;
      const effectiveWarm = vocalAmount * warmAmount;
      const effectiveComp = vocalAmount * compAmount;
      const effectiveEq = vocalAmount * eqAmount;
      const effectiveLowCut = vocalAmount * lowCutAmount;
      const effectiveLowShelf = vocalAmount * lowShelfAmount;

      const lcX = lowCutFreqPos * width;
      const shelfTransEnd = lowShelfFreqPos * width;
      const airStart = airEqFreqPos * width;

      ctx.beginPath();
      ctx.moveTo(0, centerY);
      
      const wavePath = new Path2D();
      wavePath.moveTo(0, centerY);

      let gateAtten = 1.0;

      for (let x = 0; x <= width; x += 1) {
        // Source generation
        let baseFreq = Math.sin(x * 0.03 + time) * 35;
        let midHarmonic = Math.sin(x * 0.08 + time * 1.5) * 20;
        let upperMidHarmonic = Math.sin(x * 0.15 + time * 2.3) * 10;
        let hfNoise = (Math.sin(x * 3.5) + Math.cos(x * 4.1)) * 3;

        // Ambient noise floor
        let ambientNoise = 0;
        if (currentInput > 0.01) {
            ambientNoise = (Math.random() - 0.5) * 8;
        }

        // Apply playback envelope over time
        const envelope = 0.6 + 0.4 * Math.sin(time * 0.8 + x * 0.002);
        baseFreq *= envelope * currentInput;
        midHarmonic *= envelope * currentInput;
        upperMidHarmonic *= envelope * currentInput;
        hfNoise *= envelope * currentInput;
        ambientNoise *= currentInput; // noise is relatively constant during playback

        let rawSource = baseFreq + midHarmonic + upperMidHarmonic + hfNoise + ambientNoise;

        // 1. NOISE GATE
        if (vocalAmount > 0.01 && gateThreshold > 0.01) {
           const threshAmp = gateThreshold * 30; 
           const releaseCoeff = 0.85 + (gateRelease * 0.145);
           
           if (Math.abs(rawSource) > threshAmp) {
               gateAtten = 1.0;
           } else {
               gateAtten *= releaseCoeff;
           }
           
           baseFreq *= gateAtten;
           midHarmonic *= gateAtten;
           upperMidHarmonic *= gateAtten;
           hfNoise *= gateAtten;
           ambientNoise *= gateAtten;
        }

        // 2. EQ
        let lfDamp = 1;
        if (x < lcX) lfDamp *= Math.max(0, 1 - effectiveLowCut);
        if (x < shelfTransEnd) lfDamp *= Math.max(0, 1 - effectiveLowShelf * 0.8);
        baseFreq *= lfDamp;
        
        if (x < shelfTransEnd) midHarmonic *= Math.max(0, 1 - effectiveLowShelf * 0.6);
        
        if (x > airStart) hfNoise *= (1 + effectiveEq * 4);
        
        let crest = baseFreq + midHarmonic + upperMidHarmonic + hfNoise + ambientNoise;

        // 2. COMP
        if (effectiveComp > 0 && currentInput > 0.01) {
           const compThreshold = 30 - (effectiveComp * 20); 
           const ratio = 1 + effectiveComp * (compIsDigital ? 12 : 4);
           if (Math.abs(crest) > compThreshold) {
              const excess = Math.abs(crest) - compThreshold;
              const sign = crest > 0 ? 1 : -1;
              if (compIsDigital) {
                  crest = sign * (compThreshold + excess / ratio);
              } else {
                  crest = sign * (compThreshold + Math.log1p(excess) * (15 / ratio));
              }
           }
           crest *= (1 + effectiveComp * (compIsDigital ? 0.3 : 0.6));
        }

        // 3. SAT (Tube Warmth + Drive)
        let tubeWarmth = Math.sin(x * 0.4 + time * 1.8) * (effectiveWarm * 8);
        crest += tubeWarmth;

        if (effectiveDrive > 0) {
           const clipLevel = 50 - (effectiveDrive * 25); 
           crest = Math.tanh(crest / clipLevel) * clipLevel;
        }

        // 4. AUTOTUNE
        if (vocalAmount > 0.01 && retuneSpeed > 0.01) {
          const stepSize = 8 + ((1 - retuneSpeed) * 40); 
          const targetY = Math.round(crest / stepSize) * stepSize;
          const tuneMix = retuneSpeed * vocalAmount; 
          crest = crest * (1 - tuneMix) + targetY * tuneMix;
        }

        const y = centerY - crest;
        const microJitter = (Math.random() - 0.5) * Math.abs(crest) * 0.05;

        ctx.lineTo(x, y + microJitter);
        wavePath.lineTo(x, y + microJitter);
      }

      ctx.strokeStyle = `rgba(0, 242, 255, ${0.5 + vocalAmount * 0.5})`;
      ctx.lineWidth = 1.5 + effectiveDrive * 1.5;
      ctx.stroke();

      wavePath.lineTo(width, centerY);
      wavePath.lineTo(0, centerY);
      ctx.fillStyle = `rgba(0, 242, 255, ${0.05 + vocalAmount * 0.1})`;
      ctx.fill(wavePath);
      
      if (effectiveDrive > 0) {
         const clipLevel = 50 - (effectiveDrive * 25);
         ctx.strokeStyle = `rgba(244, 63, 94, ${effectiveDrive * 0.6})`;
         ctx.setLineDash([4, 4]);
         ctx.beginPath();
         ctx.moveTo(0, centerY - clipLevel);
         ctx.lineTo(width, centerY - clipLevel);
         ctx.stroke();
         ctx.beginPath();
         ctx.moveTo(0, centerY + clipLevel);
         ctx.lineTo(width, centerY + clipLevel);
         ctx.stroke();
         ctx.setLineDash([]);
      }

      const eqPath = new Path2D();
      const lsDip = effectiveLowShelf * 40; 
      const eqBoost = effectiveEq * 60;

      if (effectiveLowCut > 0.01) {
         const cutDepth = (height - centerY) * effectiveLowCut;
         eqPath.moveTo(0, centerY + cutDepth);
         eqPath.bezierCurveTo(lcX * 0.5, centerY + cutDepth, lcX * 0.8, centerY + lsDip, lcX, centerY + lsDip);
      } else {
         eqPath.moveTo(0, centerY + lsDip);
      }

      const shelfTransStart = Math.max(lcX, shelfTransEnd - width * 0.1);

      eqPath.lineTo(shelfTransStart, centerY + lsDip);

      eqPath.bezierCurveTo(
         shelfTransStart + (shelfTransEnd - shelfTransStart) * 0.5, centerY + lsDip,
         shelfTransStart + (shelfTransEnd - shelfTransStart) * 0.5, centerY,
         shelfTransEnd, centerY
      );

      eqPath.lineTo(airStart, centerY);

      eqPath.bezierCurveTo(
        airStart + width * 0.05, centerY, 
        airStart + width * 0.1, centerY - eqBoost, 
        width, centerY - eqBoost
      );

      const eqColorFactor = Math.max(effectiveEq, effectiveLowCut, effectiveLowShelf);
      ctx.strokeStyle = `rgba(168, 85, 247, ${0.4 + eqColorFactor * 0.6})`;
      ctx.lineWidth = 2;
      ctx.stroke(eqPath);
      
      eqPath.lineTo(width, height);
      eqPath.lineTo(0, height);
      const maxEqY = centerY - eqBoost;
      const gradient = ctx.createLinearGradient(0, maxEqY, 0, centerY + lsDip);
      gradient.addColorStop(0, `rgba(168, 85, 247, ${0.1 + eqColorFactor * 0.2})`);
      gradient.addColorStop(1, 'rgba(168, 85, 247, 0)');
      ctx.fillStyle = gradient;
      ctx.fill(eqPath);

      const grValue = effectiveComp * Math.max(0, Math.sin(time * 1.2)) * 12 * currentInput;
      ctx.fillStyle = '#141518';
      ctx.fillRect(width - 24, 20, 10, 100);
      if (effectiveComp > 0 && currentInput > 0.01) {
         ctx.fillStyle = '#f43f5e';
         ctx.fillRect(width - 24, 20, 10, grValue * 4); 
      }
      ctx.fillStyle = '#5c5f66';
      ctx.font = '8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('GR', width - 19, 15);
      if (effectiveComp > 0 && currentInput > 0.01) {
        ctx.fillStyle = '#e0e0e0';
        ctx.fillText(`-${grValue.toFixed(1)}`, width - 19, 132);
      } else {
        ctx.fillStyle = '#5c5f66';
        ctx.fillText(`-0.0`, width - 19, 132);
      }

      animationFrameId = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(animationFrameId);
  }, [vocalAmount, satAmount, compAmount, eqAmount, lowCutAmount, lowShelfAmount, warmAmount, compIsDigital, lowCutFreqPos, lowShelfFreqPos, airEqFreqPos, retuneSpeed, gateThreshold, gateRelease, isPlaying]);

  // Mock calculation of DSP parameters based on vocalAmount (0.0 - 1.0)
  const getHzFromX = (x: number) => {
    const hz = 20 * Math.pow(10, 3 * x);
    if (hz >= 1000) return (hz / 1000).toFixed(1) + ' k';
    return hz.toFixed(0) + ' ';
  };

  const drive = (1 + vocalAmount * 3 * satAmount).toFixed(1);
  const compThresholdDisp = (-vocalAmount * 24 * compAmount).toFixed(1);
  const eqGain = (vocalAmount * 3 * eqAmount).toFixed(1);
  const lowCutFreqVal = getHzFromX(lowCutFreqPos);
  const lowShelfGain = (-vocalAmount * 6 * lowShelfAmount).toFixed(1);


  const renderSelector = (valueIdx: number, options: string[], onChange: (v: number) => void, label: string) => (
    <div className="flex flex-col items-center justify-center group relative w-full h-full cursor-pointer touch-none"
         onPointerDown={(e) => { e.preventDefault(); onChange((valueIdx + 1) % options.length); }}>
      <div className="relative flex flex-col items-center justify-center mt-1 mb-2">
        <div className="flex items-center justify-center bg-[#0d0e12] rounded border border-[#2d2f36] px-2 py-0.5 mt-2 mb-1 shadow-[inset_0_2px_4px_rgba(0,0,0,0.6)] min-w-[36px] h-[16px]">
          <div className="text-[10px] font-mono text-[#00f2ff] drop-shadow-[0_0_2px_rgba(0,242,255,0.8)] leading-none text-center">
            {options[valueIdx]}
          </div>
        </div>
      </div>
      <div className="text-[7.5px] font-bold tracking-[1px] text-[#5c5f66] uppercase group-hover:text-[#8e9299] transition-colors mt-auto mb-2 text-center w-full leading-none">
        {label}
      </div>
    </div>
  );

  const renderToggle = (value: boolean, onChange: (v: boolean) => void, label: string) => (
    <div className="flex flex-col items-center justify-center group relative w-full h-full cursor-pointer touch-none"
         onPointerDown={(e) => { e.preventDefault(); onChange(!value); }}>
      <div className="relative flex flex-col items-center justify-center mt-1 mb-2">
        <div className="w-[32px] h-[16px] bg-[#0d0e12] rounded-full border border-[#2d2f36] relative flex items-center p-0.5 mt-2 mb-1 shadow-[inset_0_2px_4px_rgba(0,0,0,0.6)]">
          <div 
            className="w-[12px] h-[12px] rounded-full shadow-md transition-all duration-300"
            style={{ 
              backgroundColor: value ? '#00f2ff' : '#f97316',
              boxShadow: value ? '0 0 6px rgba(0,242,255,0.6)' : '0 0 6px rgba(249,115,22,0.5)',
              transform: `translateX(${value ? 14 : 0}px)`
            }}
          />
        </div>
        <div className="text-[6.5px] font-bold tracking-widest uppercase mt-0.5" style={{ color: value ? '#00f2ff' : '#f97316' }}>
          {value ? 'DIGITAL' : 'OPTO'}
        </div>
      </div>
      <div className="text-[7.5px] font-bold tracking-[1px] text-[#5c5f66] uppercase group-hover:text-[#8e9299] transition-colors mt-auto mb-2 text-center w-full leading-none">
        {label}
      </div>
    </div>
  );

  const renderSmallKnob = (value: number, onChange: (v: number) => void, label: string, defaultValue: number = 0.0) => (
    <div className="flex flex-col items-center justify-center group relative w-full h-full">
      <div className="relative flex flex-col items-center justify-center mt-1 mb-2">
        <div 
          className="w-10 h-10 cursor-ns-resize opacity-0 absolute z-30 touch-none"
          onPointerDown={(e) => handlePointerDown(e, value, onChange)}
          onWheel={(e) => handleWheel(e, value, onChange)}
          onDoubleClick={() => onChange(defaultValue)}
          title={`Adjust ${label} vertically, double-click to reset, or use mouse wheel`}
        />
        
        <div className="absolute w-[44px] h-[44px] rounded-full border-[1.5px] border-dashed border-[#2d2f36] z-0 pointer-events-none" />
        
        <svg width="44" height="44" className="absolute z-0 pointer-events-none opacity-40 drop-shadow-[0_0_6px_rgba(0,242,255,0.6)]">
          <circle 
            cx="22" cy="22" r="21" 
            fill="none" stroke="#00f2ff" strokeWidth="2.5"
            strokeDasharray={`${value * 280 / 360 * 2 * Math.PI * 21} 1000`}
            transform="rotate(130 22 22)"
            strokeLinecap="round"
          />
        </svg>

        <div 
           className="w-[32px] h-[32px] rounded-full border-[2px] border-[#141518] shadow-[0_3px_10px_rgba(0,0,0,0.5),inset_0_1px_2px_rgba(255,255,255,0.05)] z-20 flex items-center justify-center transform" 
           style={{ 
             background: 'radial-gradient(circle at 30% 30%, #32343b, #1c1d22)',
             transform: `rotate(${-140 + value * 280}deg)`
           }}>
          <div className="w-[1.5px] h-2 bg-[#00f2ff] absolute top-1 rounded-sm shadow-[0_0_6px_rgba(0,242,255,0.6)]"></div>
        </div>
      </div>
      <div className="text-[7px] text-[#5c5f66] uppercase tracking-widest font-bold group-hover:text-[#00f2ff] transition-colors">{label}</div>
    </div>
  );

  return (
    <div className="min-h-screen text-[#e0e0e0] flex flex-col items-center justify-center font-sans relative overflow-hidden select-none" 
         style={{ background: 'radial-gradient(circle at 50% 50%,#1a1b1f 0%,#0a0a0c 100%)' }}>
      
      {/* Background ambient glow based on amount */}
      <div 
        className="absolute w-[600px] h-[600px] rounded-full blur-[120px] transition-opacity duration-300 pointer-events-none"
        style={{
          background: `radial-gradient(circle, rgba(0,242,255,${vocalAmount * 0.15}) 0%, rgba(0,0,0,0) 70%)`
        }}
      />

      {/* Header */}
      <div className="absolute top-8 flex flex-col items-center gap-4 opacity-100 z-20">
        <div className="flex items-center space-x-3">
          <Settings2 size={24} className="text-[#00f2ff]" style={{ filter: 'drop-shadow(0 0 5px rgba(0,242,255,0.6))' }} />
          <h1 className="text-xl font-black tracking-[0.2em] text-[#707075] uppercase">THE MILLI MIX - One Knob v.1</h1>
        </div>
        
        {/* Transport Controls */}
        <button 
          onClick={() => setIsPlaying(!isPlaying)}
          className={`flex items-center gap-2 px-6 py-2 rounded-full border transition-all duration-300 font-bold tracking-widest text-[10px] uppercase shadow-lg ${
            isPlaying 
              ? 'bg-[#1c1d22] border-[#f43f5e] text-[#f43f5e] shadow-[0_0_15px_rgba(244,63,94,0.3)]' 
              : 'bg-[#1c1d22] border-[#00f2ff] text-[#00f2ff] shadow-[0_0_15px_rgba(0,242,255,0.2)] hover:bg-[#25262b]'
          }`}
        >
          {isPlaying ? <Square size={12} fill="currentColor" /> : <Play size={12} fill="currentColor" />}
          {isPlaying ? 'Stop Test Signal' : 'Play Test Signal'}
        </button>
      </div>

      {/* Main UI Row */}
      <div className="flex flex-row items-center justify-center gap-6 z-10 w-full max-w-5xl mt-24">
        
        {/* Plugin UI Container (Authentic DAW Plugin Size) */}
        <div className="w-[320px] h-[530px] shrink-0 bg-[#1c1d22] border border-[#2d2f36] shadow-[0_30px_60px_rgba(0,0,0,0.6)] rounded-lg flex flex-col items-center justify-center relative z-10 transition-colors overflow-hidden">
        
        {/* Glow Orb inside plugin */}
        <div 
          className="absolute w-[240px] h-[240px] rounded-full blur-[50px] opacity-60 pointer-events-none top-8"
          style={{
            background: `radial-gradient(circle, rgba(0,242,255,${0.05 + vocalAmount * 0.1}) 0%, transparent 70%)`
          }}
        />

        {/* Plugin Header (Interior) */}
        <div className="absolute top-0 left-0 right-0 h-6 bg-[#141518] flex items-center px-3 border-b border-[#2d2f36]">
          <div className="text-[8px] font-black tracking-[1px] text-[#707075] uppercase">
            THE MILLI MIX - One Knob v.1
          </div>
        </div>

        {/* Mock Parameter Label */}
        <span className="absolute top-8 text-[#8e9299] text-[9px] font-semibold tracking-[3px] uppercase z-10">
          VOCAL_AMOUNT
        </span>

        {/* The Giant Rotary Knob (Simulated) */}
        <div className="absolute top-[175px] -translate-y-1/2 flex flex-col items-center justify-center">
          <div 
            className="w-[130px] h-[130px] cursor-ns-resize opacity-0 absolute z-30 touch-none"
            onPointerDown={(e) => handlePointerDown(e, vocalAmount, setVocalAmount)}
            onWheel={(e) => handleWheel(e, vocalAmount, setVocalAmount)}
            onDoubleClick={() => setVocalAmount(0.0)}
            title="Drag the main knob vertically, double-click to reset, or use mouse wheel"
          />
          
          {/* Outer Ring & Active Arc */}
          <div className="absolute w-[170px] h-[170px] rounded-full border-[1.5px] border-dashed border-[#2d2f36] z-0 pointer-events-none" />
          
          <svg width="170" height="170" className="absolute z-0 pointer-events-none opacity-40 drop-shadow-[0_0_8px_rgba(0,242,255,0.8)]">
            <circle 
              cx="85" cy="85" r="83.5" 
              fill="none" stroke="#00f2ff" strokeWidth="3"
              strokeDasharray={`${vocalAmount * 280 / 360 * 2 * Math.PI * 83.5} 1000`}
              transform="rotate(130 85 85)"
              strokeLinecap="round"
            />
          </svg>

          <div 
             className="w-[130px] h-[130px] rounded-full border-[3px] border-[#141518] shadow-[0_8px_20px_rgba(0,0,0,0.5),inset_0_2px_3px_rgba(255,255,255,0.05)] z-20 flex items-center justify-center transform" 
             style={{ 
               background: 'radial-gradient(circle at 30% 30%, #32343b, #1c1d22)',
               transform: `rotate(${-140 + vocalAmount * 280}deg)`
             }}>
            {/* Knob Indicator */}
            <div className="w-1 h-4 bg-[#00f2ff] absolute top-2 rounded-sm shadow-[0_0_8px_rgba(0,242,255,0.8)]"></div>
          </div>
        </div>

        {/* Value Display */}
        <div 
          className="absolute top-[285px] px-4 py-1 font-mono text-[14px] text-[#00f2ff] z-10 tracking-widest font-bold"
          style={{ fontFamily: "'Courier New', monospace", textShadow: "0 0 10px rgba(0,242,255,0.4)" }}
        >
          {(vocalAmount * 100).toFixed(1)}%
        </div>

        {/* Status Panel with Sub-knobs */}
        <div className="absolute bottom-0 left-0 right-0 h-[210px] bg-[#141518] border-t border-[#2d2f36] grid grid-cols-5 grid-rows-3 z-10">
           <div className="border-r border-b border-[#2d2f36]">
             {renderSmallKnob(satAmount, setSatAmount, "Sat")}
           </div>
           <div className="border-r border-b border-[#2d2f36]">
             {renderSmallKnob(compAmount, setCompAmount, "Comp")}
           </div>
           <div className="border-r border-b border-[#2d2f36]">
             {renderSmallKnob(lowCutAmount, setLowCutAmount, "L-Cut")}
           </div>
           <div className="border-r border-b border-[#2d2f36]">
             {renderSmallKnob(lowShelfAmount, setLowShelfAmount, "L-Shelf")}
           </div>
           <div className="border-b border-[#2d2f36]">
             {renderSmallKnob(eqAmount, setEqAmount, "Air EQ")}
           </div>
           
           <div className="border-r border-b border-[#2d2f36]">
             {renderSmallKnob(warmAmount, setWarmAmount, "Warm")}
           </div>
           <div className="border-r border-b border-[#2d2f36]">
             {renderToggle(compIsDigital, setCompIsDigital, "Comp Type")}
           </div>
           <div className="border-r border-b border-[#2d2f36]">
             {renderSmallKnob(lowCutFreqPos, setLowCutFreqPos, "Hz", 0.1706)}
           </div>
           <div className="border-r border-b border-[#2d2f36]">
             {renderSmallKnob(lowShelfFreqPos, setLowShelfFreqPos, "Hz", 0.3181)}
           </div>
           <div className="border-b border-[#2d2f36]">
             {renderSmallKnob(airEqFreqPos, setAirEqFreqPos, "Hz", 0.8257)}
           </div>

           <div className="border-r border-[#2d2f36]">
             {renderSelector(tuneKeyIdx, keys, setTuneKeyIdx, "Key")}
           </div>
           <div className="border-r border-[#2d2f36]">
             {renderSelector(tuneScaleIdx, scales, setTuneScaleIdx, "Scale")}
           </div>
           <div className="border-r border-[#2d2f36]">
             {renderSmallKnob(retuneSpeed, setRetuneSpeed, "Retune", 0.5)}
           </div>
           <div className="border-r border-[#2d2f36]">
             {renderSmallKnob(gateThreshold, setGateThreshold, "Gate Thr", 0.0)}
           </div>
           <div>
             {renderSmallKnob(gateRelease, setGateRelease, "Gate Rel", 0.5)}
           </div>
        </div>
      </div>

      {/* Visualizer Container */}
      <div className="w-[480px] h-[530px] shrink-0 bg-[#1c1d22] border border-[#2d2f36] shadow-[0_30px_60px_rgba(0,0,0,0.6)] rounded-lg flex flex-col relative z-10 overflow-hidden">
         <div className="h-6 bg-[#141518] flex items-center px-3 border-b border-[#2d2f36] shrink-0 justify-between">
            <div className="text-[8px] font-black tracking-[1px] text-[#707075] uppercase">
              Signal Analyzer
            </div>
            <div className="flex gap-3 text-[7px] font-bold tracking-widest uppercase">
              <span style={{ color: vocalAmount * gateThreshold > 0 ? '#10b981' : '#5c5f66', transition: 'color 0.3s' }}>Gate</span>
              <span style={{ color: vocalAmount * satAmount > 0 ? '#00f2ff' : '#5c5f66', transition: 'color 0.3s' }}>Saturation</span>
              <span style={{ color: vocalAmount * compAmount > 0 ? '#f43f5e' : '#5c5f66', transition: 'color 0.3s' }}>Comp</span>
              <span style={{ color: vocalAmount * lowCutAmount > 0 ? '#a855f7' : '#5c5f66', transition: 'color 0.3s' }}>L-Cut</span>
              <span style={{ color: vocalAmount * lowShelfAmount > 0 ? '#a855f7' : '#5c5f66', transition: 'color 0.3s' }}>L-Shelf</span>
              <span style={{ color: vocalAmount * eqAmount > 0 ? '#a855f7' : '#5c5f66', transition: 'color 0.3s' }}>Air EQ</span>
            </div>
         </div>

         <div className="flex-1 relative bg-[#0a0a0c]">
            <canvas 
              ref={canvasRef} 
              width={480} 
              height={506} 
              className="w-full h-full block"
            />

            <div className="absolute left-2 bottom-2 text-[8px] font-mono text-[#00f2ff] drop-shadow-[0_0_2px_rgba(0,242,255,0.8)]">20 Hz</div>
            <div className="absolute bottom-2 text-[8px] font-mono -translate-x-1/2 transition-all text-[#00f2ff] drop-shadow-[0_0_2px_rgba(0,242,255,0.8)]" style={{ left: `${lowCutFreqPos * 100}%` }}>{getHzFromX(lowCutFreqPos)}Hz</div>
            <div className="absolute bottom-2 text-[8px] font-mono -translate-x-1/2 transition-all text-[#00f2ff] drop-shadow-[0_0_2px_rgba(0,242,255,0.8)]" style={{ left: `${lowShelfFreqPos * 100}%` }}>{getHzFromX(lowShelfFreqPos)}Hz</div>
            <div className="absolute bottom-2 text-[8px] font-mono -translate-x-1/2 transition-all text-[#00f2ff] drop-shadow-[0_0_2px_rgba(0,242,255,0.8)]" style={{ left: `${airEqFreqPos * 100}%` }}>{getHzFromX(airEqFreqPos)}Hz</div>
            <div className="absolute right-2 bottom-2 text-[8px] font-mono text-[#00f2ff] drop-shadow-[0_0_2px_rgba(0,242,255,0.8)]">20 kHz</div>
            <div className="absolute right-6 top-3 text-[8px] font-mono text-[#00f2ff] drop-shadow-[0_0_2px_rgba(0,242,255,0.8)]">+12 dB</div>
            <div className="absolute left-2 top-3 text-[8px] font-mono text-[#00f2ff] drop-shadow-[0_0_2px_rgba(0,242,255,0.8)]">+12 dB</div>
            <div className="absolute left-2 bottom-[245px] text-[8px] font-mono text-[#00f2ff] drop-shadow-[0_0_2px_rgba(0,242,255,0.8)]">0 dB</div>
         </div>
      </div>

      </div>

      {/* Under-the-hood DSP readout for visual context */}
      <div className="mt-10 grid grid-cols-4 md:grid-cols-10 gap-4 text-center text-xs opacity-80 z-10 w-full max-w-[1200px] px-4">
        <div className="flex flex-col space-y-1">
          <span className="text-[#5c5f66] uppercase tracking-widest text-[9px] font-bold">Sat/Warm</span>
          <span className="font-mono text-[#00f2ff] text-[12px] whitespace-nowrap" style={{ fontFamily: "'Courier New', monospace" }}>{drive}x / {(vocalAmount * warmAmount * 100).toFixed(0)}%</span>
        </div>
        <div className="flex flex-col space-y-1 border-l border-[#2d2f36] pl-4">
          <span className="text-[#5c5f66] uppercase tracking-widest text-[9px] font-bold">Comp</span>
          <span className="font-mono text-[#00f2ff] text-[12px] whitespace-nowrap" style={{ fontFamily: "'Courier New', monospace" }}>{compIsDigital ? 'DIGI' : 'OPTO'}</span>
        </div>
        <div className="flex flex-col space-y-1 border-l border-[#2d2f36] pl-4">
          <span className="text-[#5c5f66] uppercase tracking-widest text-[9px] font-bold">Thresh</span>
          <span className="font-mono text-[#00f2ff] text-[12px] whitespace-nowrap" style={{ fontFamily: "'Courier New', monospace" }}>{compThresholdDisp} dB</span>
        </div>
        <div className="flex flex-col space-y-1 border-l border-[#2d2f36] pl-4">
          <span className="text-[#5c5f66] uppercase tracking-widest text-[9px] font-bold">Gate</span>
          <span className="font-mono text-[#00f2ff] text-[12px] whitespace-nowrap" style={{ fontFamily: "'Courier New', monospace" }}>{(gateThreshold * 100).toFixed(0)}%</span>
        </div>
        <div className="flex flex-col space-y-1 border-l border-[#2d2f36] pl-4">
          <span className="text-[#5c5f66] uppercase tracking-widest text-[9px] font-bold">Low Cut</span>
          <span className="font-mono text-[#00f2ff] text-[12px] whitespace-nowrap" style={{ fontFamily: "'Courier New', monospace" }}>{lowCutFreqVal}Hz</span>
        </div>
        <div className="flex flex-col space-y-1 border-l border-[#2d2f36] pl-4">
          <span className="text-[#5c5f66] uppercase tracking-widest text-[9px] font-bold">Low Shelf</span>
          <span className="font-mono text-[#00f2ff] text-[12px] whitespace-nowrap" style={{ fontFamily: "'Courier New', monospace" }}>{lowShelfGain} dB</span>
        </div>
        <div className="flex flex-col space-y-1 border-l border-[#2d2f36] pl-4">
          <span className="text-[#5c5f66] uppercase tracking-widest text-[9px] font-bold">Air EQ</span>
          <span className="font-mono text-[#00f2ff] text-[12px] whitespace-nowrap" style={{ fontFamily: "'Courier New', monospace" }}>+{eqGain} dB</span>
        </div>
        <div className="flex flex-col space-y-1 border-l border-[#2d2f36] pl-4">
          <span className="text-[#5c5f66] uppercase tracking-widest text-[9px] font-bold">Tune Key</span>
          <span className="font-mono text-[#00f2ff] text-[12px] whitespace-nowrap" style={{ fontFamily: "'Courier New', monospace" }}>{keys[tuneKeyIdx]} {scales[tuneScaleIdx]}</span>
        </div>
        <div className="flex flex-col space-y-1 border-l border-[#2d2f36] pl-4">
          <span className="text-[#5c5f66] uppercase tracking-widest text-[9px] font-bold">Retune</span>
          <span className="font-mono text-[#00f2ff] text-[12px] whitespace-nowrap" style={{ fontFamily: "'Courier New', monospace" }}>{(retuneSpeed * 100).toFixed(0)}%</span>
        </div>
      </div>
    </div>
  );
}
