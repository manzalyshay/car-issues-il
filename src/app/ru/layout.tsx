import RuStringsProvider from '@/components/ru/RuStringsProvider';

export default function RuLayout({ children }: { children: React.ReactNode }) {
  return <RuStringsProvider>{children}</RuStringsProvider>;
}
