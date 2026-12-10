'use client';

import type { AudienceMember } from '@/lib/types';
import { useApp } from '@/context/AppContext';

export default function VirtualAudience({ members, source }: { members: AudienceMember[]; source: 'ai' | 'local' }) {
  const { t } = useApp();
  return (
    <section className="feature-panel audience-panel" aria-labelledby="audience-title">
      <div className="feature-heading">
        <div>
          <span className="eyebrow">SPEAKUP · LIVE FEEDBACK</span>
          <h3 id="audience-title">{t('audience.title')}</h3>
          <p className="muted-copy">{t('audience.subtitle')}</p>
        </div>
        <span className={'source-pill ' + (source === 'ai' ? 'source-ai' : '')}>{source === 'ai' ? t('audience.ai') : t('audience.demo')}</span>
      </div>
      <div className="audience-grid">
        {members.map((member) => (
          <article className="audience-person" key={member.name}>
            <div className={'avatar avatar-' + member.mood} aria-hidden="true">{member.name.slice(0, 1)}</div>
            <div className="audience-person-head">
              <strong>{member.name}</strong>
              <span className={'mood-dot mood-' + member.mood} />
            </div>
            <small>{t(member.role)}</small>
            <p>{member.reaction}</p>
          </article>
        ))}
      </div>
      <p className="feature-footnote">{source === 'ai' ? t('audience.aiNote') : t('audience.demoNote')}</p>
    </section>
  );
}
