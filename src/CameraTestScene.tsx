// src/CameraTestScene.tsx — Detailed, asymmetric synthetic photo used only for camera previews/audits.
import React from 'react';

const FULL: React.CSSProperties = {position: 'absolute', inset: 0, width: '100%', height: '100%'};

export const CameraTestScene: React.FC = () => (
  <div style={{...FULL, overflow: 'hidden', background: 'linear-gradient(180deg, #75bce6 0%, #c8e5ec 35%, #f0d7a2 60%, #6c8067 60.2%, #455c4e 100%)'}}>
    <div style={{position: 'absolute', left: '72%', top: '12%', width: '10%', aspectRatio: '1', borderRadius: '50%', background: 'radial-gradient(circle at 38% 35%, #fff7c2 0 10%, #ffd36d 46%, #f49b4c 72%, transparent 74%)', boxShadow: '0 0 52px 20px rgba(255,214,126,0.35)'}} />
    <div style={{position: 'absolute', left: '-5%', bottom: '34%', width: '110%', height: '27%', background: '#617c79', clipPath: 'polygon(0 72%, 14% 34%, 26% 68%, 43% 14%, 58% 62%, 73% 28%, 88% 64%, 100% 38%, 100% 100%, 0 100%)'}} />
    <div style={{position: 'absolute', left: '43%', bottom: '34%', width: '44%', height: '23%', background: '#405e5a', clipPath: 'polygon(0 82%, 18% 38%, 36% 72%, 55% 12%, 76% 74%, 100% 34%, 100% 100%, 0 100%)'}} />
    <div style={{position: 'absolute', left: 0, right: 0, top: '60%', height: '2px', background: 'rgba(255,248,218,0.95)', boxShadow: '0 3px 8px rgba(23,49,54,0.4)'}} />
    <div style={{position: 'absolute', left: '8%', bottom: '20%', width: '12%', height: '36%', background: 'linear-gradient(90deg,#263e3f,#58736c 55%,#24383b)', clipPath: 'polygon(32% 0, 74% 0, 100% 100%, 0 100%)'}} />
    <div style={{position: 'absolute', left: '68%', bottom: '22%', width: '7%', height: '30%', background: 'linear-gradient(90deg,#8e6548,#e1b877 53%,#5a473b)', clipPath: 'polygon(28% 0, 72% 0, 100% 100%, 0 100%)'}} />
    <div style={{position: 'absolute', left: '76%', bottom: '20%', width: '15%', height: '24%', background: '#a96748', clipPath: 'polygon(0 22%, 18% 0, 41% 20%, 67% 3%, 100% 32%, 100% 100%, 0 100%)'}} />
    <div style={{position: 'absolute', left: '5%', right: '4%', bottom: 0, height: '39%', opacity: 0.32, backgroundImage: 'linear-gradient(rgba(225,239,220,0.7) 1px, transparent 1px), linear-gradient(90deg,rgba(225,239,220,0.7) 1px,transparent 1px)', backgroundSize: '36px 31px'}} />
    <div style={{position: 'absolute', left: '32%', bottom: '16%', width: '18%', height: '13%', border: '5px solid rgba(237,245,227,0.82)', borderRadius: '50% 50% 0 0', transform: 'rotate(-8deg)'}} />
    <div style={{position: 'absolute', left: '51%', top: '40%', width: '15%', height: '20%', border: '3px dashed rgba(20,46,56,0.75)', transform: 'rotate(9deg)'}} />
    <div style={{position: 'absolute', left: '47%', top: '47%', width: '3%', aspectRatio: '1', borderRadius: '50%', background: '#f6e6a7', boxShadow: '0 0 0 10px rgba(22,47,53,0.34)'}} />
    <div style={{position: 'absolute', left: '5%', top: '9%', color: '#173546', fontFamily: 'Arial,sans-serif', fontSize: 30, fontWeight: 900, letterSpacing: 2, textShadow: '0 2px 0 rgba(255,255,255,0.55)'}}>N 27° 42′</div>
    <div style={{position: 'absolute', right: '5%', top: '9%', color: '#203b46', fontFamily: 'Arial,sans-serif', fontSize: 27, fontWeight: 850}}>1977</div>
    <div style={{position: 'absolute', left: '5%', bottom: '10%', color: '#f9f1d9', fontFamily: 'Arial,sans-serif', fontSize: 25, fontWeight: 850}}>FRAME 08</div>
    <div style={{position: 'absolute', right: '5%', bottom: '10%', color: '#f9f1d9', fontFamily: 'Arial,sans-serif', fontSize: 25, fontWeight: 850}}>E 75° 48′</div>
    <div style={{position: 'absolute', left: '46%', top: '52%', color: '#102a38', fontFamily: 'Arial,sans-serif', fontSize: 24, fontWeight: 900, textShadow: '0 1px 0 #fff'}}>A7</div>
    <div style={{position: 'absolute', left: '25%', top: '18%', color: '#24424b', fontFamily: 'Arial,sans-serif', fontSize: 22, fontWeight: 750, transform: 'rotate(-7deg)'}}>VOYAGER · 24M km</div>
    <div style={{position: 'absolute', left: '5%', bottom: '3%', color: '#fff7dc', fontFamily: 'Arial,sans-serif', fontSize: 16, fontWeight: 700, letterSpacing: 1}}>FIELD NOTES — NORTH RIDGE, 05:42</div>
    <div style={{...FULL, border: '18px solid #182631', boxSizing: 'border-box', boxShadow: 'inset 0 0 0 5px rgba(246,235,202,0.92), inset 0 0 24px rgba(6,18,25,0.8)', pointerEvents: 'none'}} />
  </div>
);
