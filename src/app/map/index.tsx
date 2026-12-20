// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — map-first discovery (Frontend Phase 8, §10, §11, §12, §13)
//
// The screen §53's Journeys 1, 2, 3, 4 and 10 all run through: open the map,
// grant location, see what is nearby, filter it, select a result, open it,
// navigate to it.
//
// ── What it does not do ──────────────────────────────────────────────────────
//
// It runs no search of its own. Every result comes from the certified routes
// through `useMapSearch`, which is the same `/housing`, `/marketplace`,
// `/jobs`, `/listings`, `/community-life/*` and community-update contracts the
// list tabs already use. §31–§37 forbid duplicating those and §12 forbids a
// second search backend; this screen adds neither.
//
// It also does not request location on mount. §5 forbids making permission
// mandatory, so the map opens on the member's chosen location — which
// `store/location.ts` has always owned — and the location card is an offer
// rather than a gate. Journey 1 begins with the member accepting that offer.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/design-system';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SearchBar } from '@/components/SearchBar';
import {
  AlertFreshnessBanner,
  CategoryFilterBar,
  DiasporaMap,
  HeatLayerNotice,
  HeatMapLegend,
  LayerPicker,
  heatLayerCredit,
  LocationPermissionCard,
  MapEmptyState,
  MapErrorState,
  MapLoadingState,
  MapModeSwitcher,
  MapResultList,
  MapsGapNotice,
  MarkerCallout,
  SearchThisAreaButton,
} from '@/components/maps';
import {
  useCommunityAlerts,
  useCurrentLocation,
  useHeatLayer,
  useMapRealtime,
  useMapSearch,
  useServerClusters,
} from '@/hooks/maps';
import { useMapSessionStore } from '@/store/map-session';
import { getActiveLocation, useLocationStore } from '@/store/location';
import { useAuthStore } from '@/store/auth';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { classifyError, classifyRead } from '@/lib/maps/errors';
import { heatLayerNeedsCountry, heatLayerProblem } from '@/lib/maps/geo-client';
import { trackMapsEvent } from '@/lib/maps/analytics';
import { boundsToViewport, openingViewport, viewportToBounds, viewportToZoom } from '@/lib/maps/geo';
import { isMapEmpty, resultsInAreaLabel, totalOfClusters } from '@/lib/maps/server-clusters';
import { useClosableLayerNote } from '@/lib/maps/layer-note';
import { useChromeInset } from '@/components/layout/bottom-inset';
import {
  DISCOVERY_CATEGORIES,
  type HeatMapTimeRange,
  type HeatSafetySource,
  type MapCluster,
  type MapErrorKind,
  type MapSearchResult,
} from '@/types/maps';
import { Gutter } from '@/components/layout/gutter';

/**
 * How far around the member the discovery map opens, in kilometres. The same
 * town and country spans the alerts map uses, so the two maps agree about what
 * "here" looks like.
 */
const MAP_OPENING_RADIUS_KM = { point: 2, place: 8, country: 250 } as const;

/**
 * Why the search has nothing to show, when no answer said so (20 Dec 2026): it failed, or it is
 * held while the app believes it is offline (`classifyRead`). "Nothing here yet" was drawn for
 * both. A held refetch over results already on screen leaves them there.
 *
 * The search settles every layer, so what fails it is a layer left unanswered with nothing found
 * (`useMapSearch`), which carries no status to classify: "could not load". While the app believes
 * it is offline, that is a request that got no response, so "No connection".
 */
function searchProblem(
  search: { isError: boolean; error: unknown; isPaused: boolean; data: unknown },
  isOffline: boolean
): MapErrorKind | null {
  // Field by field: spreading a query's result would subscribe the screen to every one of them.
  const kind = classifyRead({
    isError: search.isError,
    error: search.error,
    isPaused: search.isPaused && search.data === undefined,
  });
  if (kind === null || kind === 'network-unavailable') return kind;
  return isOffline ? 'network-unavailable' : 'unknown';
}

export default function MapDiscoveryScreen() {
  const { tokens } = useTheme();

  // Carried in from whichever surface opened the map, so a member arriving from
  // the Housing tab sees homes rather than the default mix, and one arriving
  // from a neighbourhood page opens over that neighbourhood.
  const params = useLocalSearchParams<{ category?: string; lat?: string; lon?: string }>();

  const {
    viewport,
    displayMode,
    categories,
    activeLayer,
    query,
    selectedMarkerId,
    selectionOrigin,
    followUser,
    deviceLocation,
    setViewport,
    setDisplayMode,
    toggleCategory,
    setActiveLayer,
    setQuery,
    selectMarker,
    clearSelection,
    setFollowUser,
    markViewportSearched,
  } = useMapSessionStore();

  const activeLocation = useLocationStore(getActiveLocation);
  const residenceCountry = useAuthStore((s) => s.user?.residenceCountry);
  const isOffline = useConnectivityStore((s) => !s.isOnline);
  const location = useCurrentLocation();

  const { setCategories } = useMapSessionStore();
  const [showLocationCard, setShowLocationCard] = useState(true);
  const [timeRange, setTimeRange] = useState<HeatMapTimeRange>('30d');
  const [safetySource, setSafetySource] = useState<HeatSafetySource>('community-reports');
  const [showLayers, setShowLayers] = useState(false);

  // Reads the existing permission answer without prompting. §5: a map that
  // prompts the instant it opens is a map that gets denied.
  useEffect(() => {
    void location.check();
    trackMapsEvent('maps.opened', { surface: 'discovery', displayMode });

    // An incoming category narrows the map to it. Alerts are kept alongside
    // whatever else was asked for: a member looking at housing still wants to
    // know the road is closed.
    if (params.category && DISCOVERY_CATEGORIES.includes(params.category as never)) {
      const requested = params.category as (typeof DISCOVERY_CATEGORIES)[number];
      setCategories(requested === 'alert' ? ['alert'] : [requested, 'alert']);
    }
    // Once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The map opens where the member already told us they are, unless the caller
  // named a place. `store/location.ts` has owned "where am I" since before this
  // phase and this screen does not become a second source of truth for it.
  //
  // ── Sized, not only centred ─────────────────────────────────────────────────
  //
  // This used to move the centre and keep whatever span the session held — and
  // the session opens on a zero-span placeholder, so the map opened with no size
  // at all. Nothing drawn through that projection was finite, and the first
  // place outline drawn through it crashed the app (17 Sep 2026). An unsized view
  // is now rebuilt around the place at a zoom that suits it; a view the member
  // has already sized keeps its zoom.
  useEffect(() => {
    const incomingLat = Number(params.lat);
    const incomingLon = Number(params.lon);
    const hasIncoming = Number.isFinite(incomingLat) && Number.isFinite(incomingLon);

    const target = hasIncoming
      ? { latitude: incomingLat, longitude: incomingLon }
      : { latitude: activeLocation.latitude, longitude: activeLocation.longitude };

    // A named point is a street's worth; a place is a town's; a country's centroid
    // is not a place at all, so it opens wide.
    const radiusKm = hasIncoming
      ? MAP_OPENING_RADIUS_KM.point
      : activeLocation.precision === 'country'
        ? MAP_OPENING_RADIUS_KM.country
        : MAP_OPENING_RADIUS_KM.place;

    const next = openingViewport(viewport, target, radiusKm);
    if (next && next !== viewport) setViewport(next);
    // On a deliberate location change only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLocation.latitude, activeLocation.longitude, activeLocation.precision, params.lat, params.lon]);

  const bounds = useMemo(() => viewportToBounds(viewport), [viewport]);

  const search = useMapSearch({ viewport, categories, query });
  const alerts = useCommunityAlerts(bounds, categories.includes('alert'));
  // The country a rent or police layer is read within: the member's location,
  // else their residence. Nothing infers one from the viewport; with neither,
  // the layer says so rather than asking (`geo.heat.country_required`).
  const heatCountry = activeLocation.countryCode || residenceCountry || null;
  const heat = useHeatLayer(activeLayer, bounds, {
    zoom: viewportToZoom(viewport),
    timeRange,
    source: safetySource,
    countryCode: heatCountry,
  });
  // The source's credit, shown on the map for as long as its data is drawn.
  const heatCredit = activeLayer && heat.data ? heatLayerCredit(heat.data) : null;
  const heatNotice = !activeLayer
    ? null
    : heat.needsCountry
      ? activeLayer === 'safety'
        ? 'Police-recorded crime is published country by country, and this map does not know which country you are in. Set your location or your country of residence to see it.'
        : 'Rents are compared within one country, and this map does not know which country you are in. Set your location or your country of residence to see this layer.'
      : heat.isError
        ? heatLayerProblem(heat.error).detail ??
          (classifyError(heat.error) === 'network-unavailable' || isOffline
            ? 'This layer could not be loaded. Check your connection and try again.'
            : 'This layer could not be loaded just now.')
        : null;
  // The layer's note (its legend, or the notice in its place) can be closed, so
  // the map under it can be read. Picking a layer opens it again.
  const layerNote = useClosableLayerNote(activeLayer, heatNotice);
  const realtime = useMapRealtime(bounds, categories.includes('alert'));

  // Zoomed out, the map draws the platform's totals per town rather than a
  // counted page of pins (FRONTEND-MAPS-GAP-002). Not while a heat layer is on:
  // the layer is the aggregate then, and two would compete.
  const serverClusters = useServerClusters(viewport, categories, !activeLayer);
  const showsTotals = serverClusters.isAvailable && serverClusters.page !== null;
  // What the drawn totals add up to. A map drawing a total over a town must not also say "Nothing
  // here yet" (6 Dec 2026): totals replace individual pins when zoomed out, so the empty state and
  // the list heading count them as well as results.
  const totalsCount = useMemo(
    () => (showsTotals ? totalOfClusters(serverClusters.page?.clusters) : 0),
    [serverClusters.page, showsTotals]
  );

  // Place outlines were retired with the place catalogue (14 Oct 2026): the map
  // draws no boundaries and asks for none.

  // A grid cell is a count, not a list: a tap opens the area around its centre.
  // The country is the member's (their location, else their residence), because
  // nothing infers a country from a coordinate and the area route requires one.
  const handleServerClusterPress = useCallback(
    (cluster: MapCluster) => {
      const countryCode = activeLocation.countryCode || residenceCountry || '';
      router.push({
        pathname: '/map/area',
        params: {
          latitude: String(cluster.coordinate.latitude),
          longitude: String(cluster.coordinate.longitude),
          countryCode,
          origin: 'cell',
        },
      });
    },
    [activeLocation.countryCode, residenceCountry]
  );

  // Full screen, the map runs under the gesture bar; split, the list is below it.
  const chromeInset = useChromeInset('none');

  // Memoised because the `?? []` built a fresh array on every render, so the
  // marker list and the selected-result lookup below recomputed every time.
  const results = useMemo(() => search.data?.results ?? [], [search.data]);
  const markers = useMemo(() => results.map((result) => result.marker), [results]);

  const selectedResult = useMemo(
    () => results.find((result) => result.marker.id === selectedMarkerId) ?? null,
    [results, selectedMarkerId]
  );

  const handleOpen = useCallback((result: MapSearchResult) => {
    const destination = result.marker.destination;
    if (!destination) return;
    trackMapsEvent('maps.nearby_result.viewed', { markerCategory: result.marker.category });
    router.push({ pathname: destination.pathname as never, params: destination.params as never });
  }, []);

  const handleNavigate = useCallback((result: MapSearchResult) => {
    router.push({
      pathname: '/map/route',
      params: {
        destLat: String(result.marker.coordinate.latitude),
        destLon: String(result.marker.coordinate.longitude),
        destLabel: result.marker.title,
      },
    });
  }, []);

  const handleModeChange = useCallback(
    (mode: typeof displayMode) => {
      trackMapsEvent('maps.display_mode.switched', {
        displayMode: mode,
        previousDisplayMode: displayMode,
      });
      setDisplayMode(mode);
    },
    [displayMode, setDisplayMode]
  );

  const handleWiden = useCallback(() => {
    setViewport({
      ...viewport,
      latitudeDelta: viewport.latitudeDelta * 2.5,
      longitudeDelta: viewport.longitudeDelta * 2.5,
    });
  }, [setViewport, viewport]);

  const handleSearchThisArea = useCallback(() => {
    search.searchThisArea();
    markViewportSearched(viewport);
  }, [markViewportSearched, search, viewport]);

  const searchError = searchProblem(search, isOffline);
  const showMap = displayMode === 'map' || displayMode === 'split';
  const showList = displayMode === 'list' || displayMode === 'split';

  const listHeader = (
    <Gutter className="pt-3 pb-2 gap-2">
      {alerts.data && alerts.data.length > 0 ? (
        <AlertFreshnessBanner
          mode={realtime.mode}
          lastUpdatedAt={realtime.lastUpdatedAt}
          isOffline={isOffline}
        />
      ) : null}

      {search.data?.hasSimulatedResults ? (
        <MapsGapNotice gapKey="viewportSearch" compact />
      ) : null}

      <Text
        style={{ color: tokens.color.text.placeholder }}
        className="text-[11px] font-bold uppercase tracking-widest"
      >
        {search.isFetching ? 'Searching…' : resultsInAreaLabel(results.length, totalsCount)}
      </Text>

      {showsTotals ? (
        <Text
          testID="map-town-totals-note"
          style={{ color: tokens.color.text.placeholder }}
          className="text-[11px] font-semibold"
        >
          The map shows how many there are in each area. Tap one to see what is around it, or zoom in to see each one.
        </Text>
      ) : null}
    </Gutter>
  );

  // The layer's note: the notice in its place, else the legend once it has loaded. Built once, so
  // the map draws it and "Nothing here yet" makes way for it from the same value.
  const layerNoteCard = !layerNote.isOpen ? null : heatNotice ? (
    <HeatLayerNotice message={heatNotice} onClose={layerNote.close} />
  ) : activeLayer && heat.data ? (
    <HeatMapLegend
      data={heat.data}
      requestedTimeRange={timeRange}
      countryCode={heatLayerNeedsCountry(activeLayer, safetySource) ? heatCountry : null}
      onClose={layerNote.close}
    />
  ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: tokens.color.surface.background }}>
      {/* ── Header ────────────────────────────────────────────────────────── */}
      {/* The bar, as on the other maps; the search sits under it, above the map. */}
      <ScreenHeader title="Map" />
      <Gutter className="pt-2 pb-3 gap-3" style={{ backgroundColor: tokens.color.surface.card }}>
        <SearchBar
          value={query}
          onChangeText={setQuery}
          placeholder="Search homes, jobs, events, services"
          onSubmit={handleSearchThisArea}
        />

        <MapModeSwitcher mode={displayMode} onChange={handleModeChange} />
      </Gutter>

      <View className="py-2.5" style={{ backgroundColor: tokens.color.surface.card }}>
        <CategoryFilterBar
          categories={DISCOVERY_CATEGORIES}
          active={categories}
          counts={search.data?.counts}
          onToggle={(category) => {
            trackMapsEvent('maps.filter.applied', { filterKey: category });
            toggleCategory(category);
          }}
        />
      </View>

      {/* ── Location offer ────────────────────────────────────────────────── */}
      {showLocationCard && !deviceLocation && location.permission.status !== 'granted' ? (
        <Gutter className="pt-3">
          <LocationPermissionCard
            permission={location.permission}
            isResolving={location.isResolving}
            error={location.error}
            isSimulated={location.isSimulated}
            onRequest={() => void location.request()}
            onOpenSettings={() => void location.openSettings()}
            onRetry={() => void location.refresh()}
            onContinueWithout={() => setShowLocationCard(false)}
          />
        </Gutter>
      ) : null}

      {/* ── Layers ────────────────────────────────────────────────────────── */}
      {showLayers ? (
        <View className="py-3" style={{ backgroundColor: tokens.color.surface.card }}>
          <LayerPicker
            layers={[
              'community-activity',
              'housing-availability',
              'housing-price',
              'marketplace-activity',
              'jobs',
              'events',
              'safety',
              'cost-of-living',
            ]}
            active={activeLayer}
            onChange={(layer) => {
              setActiveLayer(layer);
              layerNote.reopen();
              if (layer) trackMapsEvent('maps.layer.selected', { layerId: layer });
            }}
            timeRange={timeRange}
            onTimeRangeChange={setTimeRange}
            safetySource={safetySource}
            onSafetySourceChange={setSafetySource}
          />
        </View>
      ) : null}

      {/* ── Map ───────────────────────────────────────────────────────────── */}
      {showMap ? (
        <View style={{ flex: displayMode === 'split' ? 1 : 3 }}>
          <DiasporaMap
            viewport={{
              region: viewport,
              onChange: setViewport,
              userLocation: deviceLocation,
              followUser,
              onFollowUserChange: setFollowUser,
            }}
            overlays={{
              markers,
              serverClusters: showsTotals ? serverClusters.page!.clusters : null,
              // Drawn by the surface as the server's grid squares, withheld ones in grey.
              heatLayers: activeLayer && heat.data ? [heat.data] : undefined,
              dataAttributions: heatCredit ? [heatCredit] : undefined,
            }}
            interaction={{
              onServerClusterPress: handleServerClusterPress,
              selectedMarkerId,
              onSelectMarker: (marker) => selectMarker(marker?.id ?? null, 'map'),
            }}
            chrome={{
              bottomInset: displayMode === 'map' ? chromeInset : 0,
              onOpenLayers: () => setShowLayers((open) => !open),
              hasLayers: true,
            }}
          >
            <SearchThisAreaButton
              visible={search.isViewportDirty}
              isFetching={search.isFetching}
              onPress={handleSearchThisArea}
            />

            {layerNoteCard ? (
              <View className="absolute left-3 right-3 bottom-3">{layerNoteCard}</View>
            ) : null}

            {!activeLayer ? (
              <MarkerCallout
                result={selectedResult}
                onOpen={handleOpen}
                onClose={clearSelection}
                onNavigate={() => selectedResult && handleNavigate(selectedResult)}
              />
            ) : null}
          </DiasporaMap>
        </View>
      ) : null}

      {/* ── List — §50's accessible alternative ───────────────────────────── */}
      {showList ? (
        <View style={{ flex: displayMode === 'split' ? 1 : 3 }}>
          {search.isLoading ? (
            <MapLoadingState label="Finding what is near you…" />
          ) : searchError ? (
            <Gutter className="pt-3">
              {/* Not 'offline' while the app believes it is: that kind says it is showing what was
                  saved, and a failed search shows nothing. */}
              <MapErrorState kind={searchError} onRetry={() => void search.refetch()} onWiden={handleWiden} />
            </Gutter>
          ) : (
            <MapResultList
              results={results}
              selectedMarkerId={selectedMarkerId}
              selectionOrigin={selectionOrigin}
              onSelect={(result) => selectMarker(result.marker.id, 'list')}
              onOpen={handleOpen}
              ListHeaderComponent={listHeader}
              ListEmptyComponent={
                // With totals on the map and no results to list, the heading's note says how to see
                // each one; "Nothing here yet" would contradict the totals drawn above it.
                isMapEmpty(0, totalsCount) ? (
                  <MapEmptyState
                    hasFilters={categories.length < DISCOVERY_CATEGORIES.length || Boolean(query)}
                    onClearFilters={() => setQuery('')}
                    onWiden={handleWiden}
                  />
                ) : null
              }
            />
          )}
        </View>
      ) : null}

      {/* In map-only mode the list is one control away, and the map's own
          accessibility label says so. §50 does not require the list to be on
          screen, only that it exists and is reachable.

          A layer's note sits at the foot of the map too, so the card waits while
          one is drawn and comes back once it is closed. Drawn over the note, it
          covered what the layer's figures cannot tell you (7 Dec 2026).

          A search that failed, or is held, says so in the same place: with no list on screen, the
          map said nothing at all about it (20 Dec 2026). */}
      {displayMode === 'map' && !search.isLoading && !layerNoteCard && (searchError || isMapEmpty(results.length, totalsCount)) ? (
        <View className="absolute left-4 right-4 bottom-24">
          {searchError ? (
            <MapErrorState kind={searchError} onRetry={() => void search.refetch()} onWiden={handleWiden} />
          ) : (
            <MapEmptyState
              hasFilters={categories.length < DISCOVERY_CATEGORIES.length || Boolean(query)}
              onWiden={handleWiden}
            />
          )}
        </View>
      ) : null}
    </View>
  );
}
