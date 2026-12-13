import { router } from 'expo-router';
import { backOr, openCreatedButton } from '../platform/navigation';

const mocked = router as jest.Mocked<typeof router>;

beforeEach(() => jest.clearAllMocks());

describe('backOr', () => {
  it('goes back when there is a screen to go back to', () => {
    mocked.canGoBack.mockReturnValue(true);

    backOr('/community-life/events');

    expect(mocked.back).toHaveBeenCalledTimes(1);
    expect(mocked.replace).not.toHaveBeenCalled();
  });

  it('replaces with the fallback on a screen opened from a link', () => {
    // The screen is alone in its stack, where `back()` does nothing.
    mocked.canGoBack.mockReturnValue(false);

    backOr('/community-life/events');

    expect(mocked.back).not.toHaveBeenCalled();
    expect(mocked.replace).toHaveBeenCalledWith('/community-life/events');
  });
});

describe('openCreatedButton', () => {
  // A create flow's last button. An event used to end on the provider wizard's
  // success page, which told its organiser the listing could not be made public.
  it('opens the new thing on its own page, where a draft is published', () => {
    const button = openCreatedButton('/community-life/event/e-1', '/community-life/events');

    expect(button.text).toBe('Open it');
    button.onPress();
    expect(mocked.replace).toHaveBeenCalledWith('/community-life/event/e-1');
    expect(mocked.back).not.toHaveBeenCalled();
  });

  it('goes back where the member came from when the server sent no id', () => {
    mocked.canGoBack.mockReturnValue(true);
    const button = openCreatedButton(null, '/community-life/events');

    expect(button.text).toBe('Done');
    button.onPress();
    expect(mocked.back).toHaveBeenCalledTimes(1);
    expect(mocked.replace).not.toHaveBeenCalled();
  });

  it('goes to the fallback, never a success page, when there is nowhere to go back to', () => {
    mocked.canGoBack.mockReturnValue(false);

    openCreatedButton(null, '/community-life').onPress();

    expect(mocked.replace).toHaveBeenCalledWith('/community-life');
  });
});
