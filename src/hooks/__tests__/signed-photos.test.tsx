/**
 * A listing's gallery says what it knows about its photographs (13 Dec 2026).
 *
 * A home's page and an item's page minted one signed link per photograph and
 * dropped any that failed, so a page whose links all failed said "No photos of
 * this property" about a home with three. Only a 404 or a 410 says a photograph
 * is gone; anything else is unknown, and the gallery says the photos did not load.
 */
import MockAdapter from 'axios-mock-adapter';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { apiClient } from '@/lib/transport/apiClient';
import { marketplaceMediaIds } from '@/types/marketplace';
import { useSignedPhotos } from '../media';

let api: MockAdapter;
beforeEach(() => {
  api = new MockAdapter(apiClient);
});
afterEach(() => api.restore());

const signed = (id: string) => new RegExp(`/media/${id}/signed-url$`);
const link = (id: string, n = 1) => ({ data: { url: `https://media.example/${id}?sig=${n}` } });

type Handler = ReturnType<MockAdapter['onPost']>;

describe('useSignedPhotos', () => {
  it('says there are none when the listing has none', () => {
    const { result } = renderHook(() => useSignedPhotos([]));

    expect(result.current.state).toBe('none');
    expect(result.current.uris).toEqual([]);
  });

  it('says they are loading while the links are minted, never that there are none', async () => {
    api.onPost(signed('a')).reply(200, link('a'));
    const { result } = renderHook(() => useSignedPhotos(['a']));

    expect(result.current.state).toBe('loading');
    await waitFor(() => expect(result.current.state).toBe('shown'));
    expect(result.current.uris).toEqual(['https://media.example/a?sig=1']);
  });

  it('shows the ones that load, in order', async () => {
    api.onPost(signed('a')).reply(200, link('a'));
    api.onPost(signed('b')).reply(500);
    api.onPost(signed('c')).reply(200, link('c'));
    const { result } = renderHook(() => useSignedPhotos(['a', 'b', 'c']));

    await waitFor(() => expect(result.current.state).toBe('shown'));
    expect(result.current.uris).toEqual(['https://media.example/a?sig=1', 'https://media.example/c?sig=1']);
  });

  it.each<[string, (handler: Handler) => unknown]>([
    ['a server error', (handler) => handler.reply(500)],
    ['a dropped connection', (handler) => handler.networkError()],
    ['a request that timed out', (handler) => handler.timeout()],
    ['an answer with no link in it', (handler) => handler.reply(200, { data: {} })],
  ])('says they did not load after %s, not that there are none', async (_cause, answer) => {
    answer(api.onPost(signed('a')));
    answer(api.onPost(signed('b')));
    const { result } = renderHook(() => useSignedPhotos(['a', 'b']));

    await waitFor(() => expect(result.current.state).toBe('failed'));
    expect(result.current.uris).toEqual([]);
  });

  it.each([404, 410])('says there are none when the platform says every one is gone (%i)', async (status) => {
    api.onPost(signed('a')).reply(status);
    const { result } = renderHook(() => useSignedPhotos(['a']));

    await waitFor(() => expect(result.current.state).toBe('none'));
  });

  it('says they did not load when one is gone and the rest are unanswered', async () => {
    api.onPost(signed('a')).reply(404);
    api.onPost(signed('b')).reply(503);
    const { result } = renderHook(() => useSignedPhotos(['a', 'b']));

    await waitFor(() => expect(result.current.state).toBe('failed'));
  });

  it('mints again on retry, and shows them once they load', async () => {
    let calls = 0;
    api.onPost(signed('a')).reply(() => (calls++ === 0 ? [500] : [200, link('a')]));
    const { result } = renderHook(() => useSignedPhotos(['a']));
    await waitFor(() => expect(result.current.state).toBe('failed'));

    act(() => result.current.retry());

    expect(result.current.state).toBe('loading');
    await waitFor(() => expect(result.current.state).toBe('shown'));
    expect(result.current.uris).toEqual(['https://media.example/a?sig=1']);
  });

  it('keeps the photographs on screen while a refresh mints them again', async () => {
    let calls = 0;
    api.onPost(signed('a')).reply(() => [200, link('a', ++calls)]);
    const { result, rerender } = renderHook(({ renewal }: { renewal: number }) => useSignedPhotos(['a'], renewal), {
      initialProps: { renewal: 0 },
    });
    await waitFor(() => expect(result.current.uris).toEqual(['https://media.example/a?sig=1']));

    rerender({ renewal: 1 });

    expect(result.current.state).toBe('shown');
    expect(result.current.uris).toEqual(['https://media.example/a?sig=1']);
    await waitFor(() => expect(result.current.uris).toEqual(['https://media.example/a?sig=2']));
  });

  // A refresh whose links go unanswered is not a reason to take photographs off the screen. The one the platform
  // says is gone goes, which is also what shows the renewal has settled.
  it('keeps a photograph whose renewal goes unanswered, and drops one the platform says is gone', async () => {
    const calls = { a: 0, b: 0 };
    api.onPost(signed('a')).reply(() => (calls.a++ === 0 ? [200, link('a')] : [503]));
    api.onPost(signed('b')).reply(() => (calls.b++ === 0 ? [200, link('b')] : [404]));
    const { result, rerender } = renderHook(({ renewal }: { renewal: number }) => useSignedPhotos(['a', 'b'], renewal), {
      initialProps: { renewal: 0 },
    });
    await waitFor(() => expect(result.current.uris).toHaveLength(2));

    rerender({ renewal: 1 });

    await waitFor(() => expect(result.current.uris).toEqual(['https://media.example/a?sig=1']));
    expect(result.current.state).toBe('shown');
  });

  it('takes each renewed link, and keeps the old one where a renewal goes unanswered', async () => {
    const calls = { a: 0, b: 0 };
    api.onPost(signed('a')).reply(() => [200, link('a', ++calls.a)]);
    api.onPost(signed('b')).reply(() => (calls.b++ === 0 ? [200, link('b')] : [500]));
    const { result, rerender } = renderHook(({ renewal }: { renewal: number }) => useSignedPhotos(['a', 'b'], renewal), {
      initialProps: { renewal: 0 },
    });
    await waitFor(() => expect(result.current.uris).toHaveLength(2));

    rerender({ renewal: 1 });

    await waitFor(() =>
      expect(result.current.uris).toEqual(['https://media.example/a?sig=2', 'https://media.example/b?sig=1'])
    );
  });

  it('does not mint again for the same photographs in a new array', async () => {
    api.onPost(signed('a')).reply(200, link('a'));
    const { result, rerender } = renderHook(({ ids }: { ids: string[] }) => useSignedPhotos(ids), {
      initialProps: { ids: ['a'] },
    });
    await waitFor(() => expect(result.current.state).toBe('shown'));

    rerender({ ids: ['a'] });

    expect(result.current.state).toBe('shown');
    expect(api.history.post).toHaveLength(1);
  });
});

describe('marketplaceMediaIds', () => {
  it('reads either form of reference, in order, each once', () => {
    expect(marketplaceMediaIds({ media: [{ mediaId: 'a' }, 'b', { mediaId: 'a' }, { mediaId: '' }, null] })).toEqual([
      'a',
      'b',
    ]);
  });

  it('reads nothing from a listing without media', () => {
    expect(marketplaceMediaIds(null)).toEqual([]);
    expect(marketplaceMediaIds({ media: 'not a list' })).toEqual([]);
  });
});
