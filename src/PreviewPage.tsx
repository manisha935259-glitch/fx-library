// src/PreviewPage.tsx — High-contrast, failure-visible page composition for phone previews.
import React from 'react';
import {AbsoluteFill, Img} from 'remotion';

export type PreviewPageProps = {
  category: string;
  engineName: string;
  variantId: string;
  paramsText: string;
  frames: readonly {label: string; src: string}[];
};

const frameImageStyle: React.CSSProperties = {
  width: '100%', height: '100%', objectFit: 'contain', display: 'block',
  backgroundColor: '#020617',
};

export const PreviewPage: React.FC<Partial<PreviewPageProps> | undefined> = (props) => {
  const complete = Boolean(
    props?.category && props.engineName && props.variantId && props.paramsText &&
    Array.isArray(props.frames) && props.frames.length === 4 &&
    props.frames.every((frame) => frame?.label && frame?.src),
  );
  const frames = Array.isArray(props?.frames) ? props.frames : [];

  return (
    <AbsoluteFill style={{backgroundColor: '#111827', color: '#f8fafc', fontFamily: 'Arial, Helvetica, sans-serif', boxSizing: 'border-box', padding: '24px 28px'}}>
      <header style={{height: 150, flex: '0 0 150px', overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'center', borderBottom: '2px solid #334155'}}>
        <div style={{fontSize: 16, fontWeight: 700, color: '#38bdf8', textTransform: 'uppercase'}}>{props?.category || 'CATEGORY MISSING'}</div>
        <div style={{fontSize: 36, fontWeight: 800, lineHeight: 1.15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>{props?.engineName || 'UNKNOWN ENGINE'}</div>
        <div style={{fontSize: 23, fontWeight: 700, marginTop: 4, color: '#e2e8f0'}}>{props?.variantId || 'NO VARIANT ID'}</div>
        <div style={{fontSize: 15, lineHeight: 1.2, marginTop: 5, maxHeight: 50, overflow: 'hidden', overflowWrap: 'anywhere', color: '#cbd5e1'}}>{props?.paramsText || 'NO PARAMS RECEIVED'}</div>
      </header>
      {!complete ? (
        <div style={{marginTop: 22, padding: 18, border: '3px solid #ef4444', borderRadius: 12, color: '#fecaca', backgroundColor: '#450a0a', fontSize: 30, fontWeight: 900}}>
          NO PROPS RECEIVED
        </div>
      ) : (
        <main style={{position: 'absolute', left: 28, right: 28, top: 190, bottom: 24, display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: 18}}>
          {frames.map((frame) => (
            <section key={frame.label} style={{minWidth: 0, minHeight: 0, backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: 10, padding: 8, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 5}}>
              <div style={{flex: 1, minHeight: 0, overflow: 'hidden', backgroundColor: '#020617'}}>
                <Img src={frame.src} alt={`${frame.label} progress frame`} style={frameImageStyle} />
              </div>
              <div style={{height: 25, flex: '0 0 25px', textAlign: 'center', fontSize: 18, lineHeight: '25px', fontWeight: 800, color: '#f8fafc'}}>{frame.label}</div>
            </section>
          ))}
        </main>
      )}
    </AbsoluteFill>
  );
};

export const ArtifactImageAudit: React.FC<{src: string}> = ({src}) => (
  <AbsoluteFill style={{backgroundColor: '#111827', display: 'grid', placeItems: 'center'}}>
    {src ? <Img src={src} style={{width: '100%', height: '100%', objectFit: 'contain'}} /> : <div style={{color: '#ef4444', fontSize: 44, fontWeight: 900}}>NO SOURCE</div>}
  </AbsoluteFill>
);

export const PreviewPageSelfTest: React.FC = () => (
  <AbsoluteFill style={{backgroundColor: '#111827', color: '#f8fafc', fontFamily: 'Arial, Helvetica, sans-serif', padding: 36, boxSizing: 'border-box'}}>
    <div style={{fontSize: 38, fontWeight: 900, marginBottom: 14}}>PAGE RENDER SELF-TEST</div>
    <div style={{fontSize: 24, color: '#cbd5e1'}}>This text and the four colored shapes must be visible.</div>
    <div style={{position: 'absolute', left: 36, right: 36, top: 180, bottom: 36, display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: 24}}>
      <div style={{backgroundColor: '#ef4444', borderRadius: 16, display: 'grid', placeItems: 'center', fontSize: 32, fontWeight: 900}}>RED CIRCLE<div style={{width: 75, height: 75, borderRadius: '50%', backgroundColor: '#fff'}} /></div>
      <div style={{backgroundColor: '#0284c7', borderRadius: 16, display: 'grid', placeItems: 'center', fontSize: 32, fontWeight: 900}}>BLUE SQUARE<div style={{width: 76, height: 76, backgroundColor: '#facc15'}} /></div>
      <div style={{backgroundColor: '#15803d', borderRadius: 16, display: 'grid', placeItems: 'center', fontSize: 32, fontWeight: 900}}>GREEN TILE<div style={{width: 110, height: 54, backgroundColor: '#a3e635', transform: 'rotate(-12deg)'}} /></div>
      <div style={{backgroundColor: '#7e22ce', borderRadius: 16, display: 'grid', placeItems: 'center', fontSize: 32, fontWeight: 900}}>PURPLE TILE<div style={{width: 90, height: 90, borderRadius: '50%', backgroundColor: '#fb7185'}} /></div>
    </div>
  </AbsoluteFill>
);
