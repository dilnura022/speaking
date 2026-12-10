import type { Metadata } from 'next';
import CommunityPage from '@/components/CommunityPage';

export const metadata: Metadata = {
  title: 'SpeakUp — O‘quvchilar audiosi',
  description: 'Boshqa o‘quvchilar ulashgan nutq mashqlarini tinglang va izoh qoldiring.'
};

export default function Page() {
  return <CommunityPage />;
}
