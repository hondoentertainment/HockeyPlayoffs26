import { getAllSeries, getConfig } from "./db";
import { fetchNhlSeries, fillFromNhl } from "./nhl";
import { saveSeries } from "./save-series";

/** Bring this season up to date with the NHL. Returns how many series changed. */
export async function syncFromNhl(): Promise<number> {
  const { SEASON } = await getConfig();
  return saveSeries(fillFromNhl(await getAllSeries(), await fetchNhlSeries(SEASON)));
}
