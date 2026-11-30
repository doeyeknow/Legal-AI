import { ImageResponse } from 'next/og';
import { NextRequest } from 'next/server';

export const runtime = 'edge';

// Topic hero image for library, guide, and homepage
// slides: a branded 1200x630 graphic naming the topic.
export function GET(req: NextRequest) {
  const title = (req.nextUrl.searchParams.get('title') || 'Document library').slice(0, 90);
  const category = (req.nextUrl.searchParams.get('category') || 'quikForm').slice(0, 60);
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 56,
          backgroundColor: '#141a26',
          color: '#f5efe0',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 32, fontWeight: 800, color: '#d4af37' }}>quikForm</div>
          <div style={{ fontSize: 22, color: '#d4af37' }}>{category}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 56, fontWeight: 800 }}>{title}</div>
          <div style={{ fontSize: 26, color: '#c9c2ae', marginTop: 16 }}>
            Plain-English interview - filing-ready PDF - next-step instructions
          </div>
        </div>
        <div style={{ width: 180, height: 10, backgroundColor: '#d4af37' }} />
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
