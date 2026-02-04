import './global.css';

export const metadata = {
  title: 'MysteryBox',
  description: 'Provably fair unboxing with instant inventory.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
