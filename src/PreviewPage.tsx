// src/PreviewPage.tsx — Phone-readable page of four progress frames for one FX variant.
import React from 'react';

export type PreviewPageProps = {
  engineName: string;
  variantId: string;
  paramsText: string;
  frames: readonly {label: string; src: string}[];
};

const frameLayout: React.CSSProperties = {
  width: '100%',
  height: '100%',
  objectFit: 'contain',
  backgroundColor: '#111827',
  display: 'block',
};

export const PreviewPage: React.FC<PreviewPageProps> = ({engineName, variantId, paramsText, frames}) => (
  <div style={{
    position: 'absolute', inset: 0, boxSizing: 'border-box', padding: '24px 28px',
    backgroundColor: '#f1f5f9', color: '#0f172a', fontFamily: 'Arial, Helvetica, sans-serif',
  }}>
    <header style={{height: 150, overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'center'}}>
      <div style={{fontSize: 36, fontWeight: 800, lineHeight: 1.15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>{engineName}</div>
      <div style={{fontSize: 23, fontWeight: 700, marginTop: 7, color: '#334155'}}>{variantId}</div>
      <div style={{fontSize: 15, lineHeight: 1.2, marginTop: 7, maxHeight: 54, overflow: 'hidden', overflowWrap: 'anywhere', color: '#475569'}}>{paramsText}</div>
    </header>
    <main style={{position: 'absolute', left: 28, right: 28, top: 180, bottom: 24, display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: 18}}>
      {frames.map((frame) => (
        <section key={frame.label} style={{minWidth: 0, minHeight: 0, backgroundColor: '#fff', border: '1px solid #cbd5e1', borderRadius: 10, padding: 8, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 5}}>
          <div style={{flex: 1, minHeight: 0, overflow: 'hidden', backgroundColor: '#111827'}}>
            <img src={frame.src} alt={`${frame.label} progress frame`} style={frameLayout} />
          </div>
          <div style={{height: 25, flex: '0 0 25px', textAlign: 'center', fontSize: 18, lineHeight: '25px', fontWeight: 800, color: '#334155'}}>{frame.label}</div>
        </section>
      ))}
    </main>
  </div>
);
