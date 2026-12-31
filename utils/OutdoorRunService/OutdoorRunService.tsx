import {eq, SQL} from 'drizzle-orm';
import {schema} from '../../db/schema';
import {Entry, EntryType, OutdoorRun, OutdoorRunEntryUpsertDto, PostEntryUpsertDto} from '../../openapi-client';
import {asyncDrizzle, DrizzleDb} from '../drizzle';
import {Logger} from '../Logger/Logger';
import {WorkoutProxyTyped, QuantitySampleTyped, WorkoutActivityType, WorkoutRouteLocation} from '@kingstinct/react-native-healthkit';
import {AppOutdoorRun} from '../../types/models/AppOutdoorRun';
import {AuthUser} from '../../components/providers/AuthProvider/types/AuthUser';
import {batch} from '../batch';
import {IEntryService} from '../../types/IEntryService';
import {BaseEntry, OutdoorRunAppEntry} from '../../types/models/AppEntry';
import {PathUtility} from '../PathUtility/PathUtility';
import {WeightService} from '../WeightService/WeightService';
import {Coords} from '@gabriel-sisjr/react-native-background-location';
import {EntryCreateParams} from '../EntryRepositoryService/types/EntryCreateParams';
import {transactionAsync} from '../runTransaction';
import {EntryRepositoryService} from '../EntryRepositoryService/EntryRepositoryService';
import {WorkoutCalorieUtility} from '../WorkoutCalorieUtility/WorkoutCalorieUtility';
import {ActivityType} from '../WorkoutCalorieUtility/types/ActivityType';
export class OutdoorRunService implements IEntryService<EntryType.OUTDOOR_RUN> {
  protected logger: Logger;
  protected pathUtility = new PathUtility();
  protected weightService: WeightService;
  protected db: DrizzleDb;
  protected entryRepositoryService: EntryRepositoryService;
  protected workoutCalorieUtility: WorkoutCalorieUtility;

  constructor(db: DrizzleDb, entryRepositoryService: EntryRepositoryService, weightService: WeightService) {
    this.logger = new Logger(OutdoorRunService.name);
    this.weightService = weightService;
    this.entryRepositoryService = entryRepositoryService;
    this.db = db;
    this.workoutCalorieUtility = new WorkoutCalorieUtility(weightService);
  }
  async create(outdoorRun: AppOutdoorRun, db: DrizzleDb): Promise<number> {
    throw new Error('Not implemented');
  }

  async update(entry: OutdoorRunAppEntry, db: DrizzleDb): Promise<void> {
    this.logger.info(`Updating outdoor run ${entry.id}`);
    await db.update(schema.outdoorRuns).set({
      duration: entry.outdoorRun.duration,
      distance: entry.outdoorRun.distance,
      pace: entry.outdoorRun.pace,
      maxPace: entry.outdoorRun.maxPace,
      calories: entry.outdoorRun.calories,
    }).where(
      eq(schema.outdoorRuns.id, entry.outdoorRun.id)
    );
    if (!entry.outdoorRun.geoData) {
      await db.delete(schema.outdoorRunGeoData).where(eq(schema.outdoorRunGeoData.outdoorRunId, entry.outdoorRun.id));
    }
    if (!entry.outdoorRun.heartRateData) {
      await db.delete(schema.outdoorRunHeartrateData).where(eq(schema.outdoorRunHeartrateData.outdoorRunId, entry.outdoorRun.id));
    }
  }

  async loadMap(ids: number[], trx?: DrizzleDb): Promise<Map<number, AppOutdoorRun>> {
    const db = trx ?? this.db;
    const outdoorRuns: AppOutdoorRun[] = await db.query.outdoorRuns.findMany({
      where: (t, op) => op.inArray(t.id, ids),
      with: {
        geoData: true,
        heartRateData: true,
      },
    });
    // hack for inifinities
    return new Map(outdoorRuns.map((x) => [x.id, {
      ...x,
      pace: Number.isFinite(x.pace) ? x.pace : 0,
      maxPace: Number.isFinite(x.maxPace) ? x.maxPace : 0,
      cadence: Number.isFinite(x.cadence) ? x.cadence : 0,
      maxCadence: Number.isFinite(x.maxCadence) ? x.maxCadence : 0,
      elevationGain: Number.isFinite(x.elevationGain) ? x.elevationGain : 0,
      heartRate: Number.isFinite(x.heartRate) ? x.heartRate : 0,
      maxHeartRate: Number.isFinite(x.maxHeartRate) ? x.maxHeartRate : 0,
      calories: Number.isFinite(x.calories) ? x.calories : 0,
    }]));
  }
  construct(row: BaseEntry, value: AppOutdoorRun): OutdoorRunAppEntry & {type: EntryType.OUTDOOR_RUN;} {
    return {
      ...row,
      type: EntryType.OUTDOOR_RUN,
      outdoorRun: value,
    };
  }

  getObject(entry: Entry): OutdoorRun | null {
    return entry.outdoorRun ?? null;
  }

  getSearchFilter(query: string): SQL | null {
    return null;
  }

  getUpsertDto(entry: OutdoorRunAppEntry, dto: PostEntryUpsertDto): OutdoorRunEntryUpsertDto {
    const data: OutdoorRunEntryUpsertDto = {
      ...dto,
      type: 'OutdoorRun',
      outdoorRun: {
        ...entry.outdoorRun,
        geoData: entry.outdoorRun.geoData?.map(this.pathUtility.toPathPoint) ?? [],
        heartRateData: entry.outdoorRun.heartRateData?.map((x) => [Math.round(x.heartRate), x.timestamp]) ?? [],
      },
    };
    return data;
  }

  async deleteById(id: number, db: DrizzleDb): Promise<void> {
    await db.delete(schema.outdoorRunGeoData).where(eq(schema.outdoorRunGeoData.outdoorRunId, id));
    await db.delete(schema.outdoorRunHeartrateData).where(eq(schema.outdoorRunHeartrateData.outdoorRunId, id));
    await db.delete(schema.outdoorRuns).where(eq(schema.outdoorRuns.id, id));
  }

  async processPulledItems(db: DrizzleDb, items: [string, OutdoorRun][]): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    if (items.length === 0) {
      return map;
    }
    for (const [id, item] of items) {
      const input: typeof schema.outdoorRuns.$inferInsert = {
        duration: item.duration,
        userId: item.userId,
        distance: item.distance,
        pace: item.pace,
        maxPace: item.maxPace,
        calories: item.calories,
        start: item.start,
        end: item.end,
      };
      const rows = await db.insert(schema.outdoorRuns).values(input).returning();
      const row = rows[0];
      if (!row) {
        throw new Error('Outdoor run not found');
      }
      map.set(id, row.id);
      const outdoorRunId = row.id;
      const geoData = item.geoData?.map((geoDataRow) => {
        const geoData = this.pathUtility.fromPathPoint(geoDataRow);
        return {
          outdoorRunId: outdoorRunId,
          latitude: geoData.latitude,
          longitude: geoData.longitude,
          altitude: geoData.altitude,
          course: geoData.course,
          speed: geoData.speed,
          speedAccuracy: geoData.speedAccuracy,
          horizontalAccuracy: geoData.horizontalAccuracy,
          verticalAccuracy: geoData.verticalAccuracy,
          distance: geoData.distance,
          timestamp: geoData.timestamp,
        };
      }) ?? [];
      await db.delete(schema.outdoorRunGeoData).where(eq(schema.outdoorRunGeoData.outdoorRunId, outdoorRunId));
      if (geoData.length > 0) {
        // for (const geoDataItem of geoData) {
        //   await db.insert(schema.outdoorRunGeoData).values(geoDataItem);
        // }
        // await db.insert(schema.geoData).values(geoData);
        await batch(geoData, 200, async (batch) => {
          return await db.insert(schema.outdoorRunGeoData).values(batch).returning();
        });
      }
      const heartRateData: typeof schema.outdoorRunHeartrateData.$inferInsert[] = item.heartRateData?.map((heartRateData) => {
        return {
          outdoorRunId: outdoorRunId,
          timestamp: heartRateData[1],
          heartRate: heartRateData[0],
        };
      }) ?? [];
      await db.delete(schema.outdoorRunHeartrateData).where(eq(schema.outdoorRunHeartrateData.outdoorRunId, outdoorRunId));
      if (heartRateData.length > 0) {
        await batch(heartRateData, 300, async (batch) => {
          return await db.insert(schema.outdoorRunHeartrateData).values(batch).returning();
        });
      }
    }
    return map;
  }

  async import(
    user: AuthUser,
    workout: WorkoutProxyTyped,
    routes: WorkoutRouteLocation[],
    hr: readonly QuantitySampleTyped<'HKQuantityTypeIdentifierHeartRate'>[],
    db: DrizzleDb
  ): Promise<AppOutdoorRun> {
    if (workout.workoutActivityType !== WorkoutActivityType.running) {
      throw new Error('Workout activity type is not running');
    }
    const distance = workout.totalDistance?.quantity ?? 0;
    const duration = workout.duration.quantity;
    const pace = (duration / distance) * 1000;
    const maxPace = pace;
    const row: typeof schema.outdoorWalks.$inferInsert = {
      externalId: null,
      duration: workout.duration.quantity,
      userId: user.id,
      distance: distance,
      pace: pace,
      maxPace: maxPace,
      calories: workout.totalEnergyBurned?.quantity ?? 0,
      start: workout.startDate,
      end: workout.endDate,
    };
    const outdoorRunRows = await db.insert(schema.outdoorRuns).values(row).returning();
    const outdoorRunRow = outdoorRunRows[0];
    if (!outdoorRunRow) {
      throw new Error('Outdoor walk row not found');
    }
    const pathData: typeof schema.outdoorRunGeoData.$inferInsert[] = routes.map((point) => {
      return {
        outdoorRunId: outdoorRunRow.id,
        latitude: point.latitude,
        longitude: point.longitude,
        altitude: point.altitude,
        timestamp: point.date.getTime() - workout.startDate.getTime(),
        distance: point.distance,
        course: point.course,
        speed: point.speed,
        speedAccuracy: point.speedAccuracy,
        horizontalAccuracy: point.horizontalAccuracy,
        verticalAccuracy: point.verticalAccuracy,
      };
    });
      // for (const pathDataItem of pathData) {
      //   await db.insert(schema.outdoorRunGeoData).values(pathDataItem);
      // }
    if (pathData.length > 0) {
      await batch(pathData, 200, async (batch) => {
        return await db.insert(schema.outdoorRunGeoData).values(batch).returning();
      });
    }
    const heartRateData: typeof schema.outdoorRunHeartrateData.$inferInsert[] = hr.map((hr) => {
      return {
        outdoorRunId: outdoorRunRow.id,
        timestamp: hr.startDate.getTime() - workout.startDate.getTime(),
        heartRate: Math.round(hr.quantity),
      };
    });

    // for (const heartRateDataItem of heartRateData) {
    //   await db.insert(schema.outdoorRunHeartrateData).values(heartRateDataItem);
    // }
    if (heartRateData.length > 0) {
      await batch(heartRateData, 300, async (batch) => {
        return await db.insert(schema.outdoorRunHeartrateData).values(batch).returning();
      });
    }

    const result: AppOutdoorRun = {
      id: outdoorRunRow.id,
      externalId: outdoorRunRow.externalId,
      duration: outdoorRunRow.duration,
      userId: outdoorRunRow.userId,
      distance: outdoorRunRow.distance,
      pace: outdoorRunRow.pace,
      maxPace: outdoorRunRow.maxPace,
      geoData: pathData.map((row) => ({
        timestamp: row.timestamp,
        latitude: row.latitude,
        longitude: row.longitude,
        altitude: row.altitude,
        course: row.course ?? null,
        speed: row.speed ?? null,
        speedAccuracy: row.speedAccuracy ?? null,
        horizontalAccuracy: row.horizontalAccuracy ?? null,
        verticalAccuracy: row.verticalAccuracy ?? null,
        distance: row.distance ?? null,
      })),
      heartRateData: heartRateData.map((row) => ({
        timestamp: row.timestamp,
        heartRate: row.heartRate,
      })),
      cadence: outdoorRunRow.cadence,
      maxCadence: outdoorRunRow.maxCadence,
      elevationGain: null,
      heartRate: outdoorRunRow.heartRate,
      maxHeartRate: outdoorRunRow.maxHeartRate,
      calories: outdoorRunRow.calories,
      start: outdoorRunRow.start,
      end: outdoorRunRow.end,
    };
    return result;
  }
  async wipeLocalData(db: DrizzleDb): Promise<boolean> {
    await db.delete(schema.outdoorRunGeoData);
    await db.delete(schema.outdoorRunHeartrateData);
    await db.delete(schema.outdoorRuns);
    return true;
  }

  async createEntry(user: AuthUser, start: Date, end: Date, path: Coords[], entryParams?: EntryCreateParams): Promise<OutdoorRunAppEntry> {
    const db = await asyncDrizzle();
    return await transactionAsync(db, async (trx) => {
      const pathPoints = this.pathUtility.coordsToPathPoints(path, start);
      const smoothed = this.pathUtility.normalizePath(pathPoints);
      const duration = Math.round((end.getTime() - start.getTime()) / 1000);
      const distance = this.pathUtility.totalDistance(smoothed);
      const pace = duration * 1000 / distance;
      const calories = await this.workoutCalorieUtility.calculateCaloriesWithUser(
        ActivityType.Running,
        start,
        duration,
        user.id,
        distance
      );
      const outdoorRun: OutdoorRun = {
        duration: duration,
        distance: distance,
        pace: pace,
        maxPace: 0,
        calories,
        start: start,
        end: end,
        id: 0,
        userId: user.id,
        cadence: null,
        maxCadence: null,
        heartRate: null,
        maxHeartRate: null,
        elevationGain: null,
        heartRateData: null,
        geoData: smoothed.map(this.pathUtility.toPathPoint),
      };
      const recordMap = await this.processPulledItems(trx, [['noMatter', outdoorRun]]);
      const map = await this.loadMap(Array.from(recordMap.values()), trx);
      const values = Array.from(map.values());
      const run = values[0];
      if (!run) {
        throw new Error('Outdoor run not found');
      }
      const entry = await this.entryRepositoryService.create(trx, user, EntryType.OUTDOOR_RUN, 'outdoorRunId', run.id, {
        ...entryParams,
        time: start,
      });
      const result = this.construct(entry, run);
      return result;
    });
  }

  async normalizeEntry(outdoorWalk: AppOutdoorRun, usePath: boolean = true): Promise<AppOutdoorRun> {
    const geoData = outdoorWalk.geoData ?? [];
    const smoothed = usePath ? this.pathUtility.normalizePath(geoData) : geoData;
    const duration = Math.round((outdoorWalk.end.getTime() - outdoorWalk.start.getTime()) / 1000);
    const distance = usePath ? this.pathUtility.totalDistance(smoothed) : outdoorWalk.distance;
    const pace = duration * 1000 / distance;
    const calories = await this.workoutCalorieUtility.calculateCaloriesWithUser(
      ActivityType.Running,
      outdoorWalk.start,
      duration,
      outdoorWalk.userId,
      distance
    );
    const result: AppOutdoorRun = {
      ...outdoorWalk,
      duration: duration,
      distance: distance,
      pace: pace,
      maxPace: 0,
      calories,
      cadence: null,
      maxCadence: null,
      heartRate: null,
      maxHeartRate: null,
      elevationGain: null,
      heartRateData: null,
      geoData: smoothed,
    };
    return result;
  }


}
