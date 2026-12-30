import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test as nodeTest } from "node:test";
import vm from "node:vm";

/**
 * Every test builds the whole city, one after the other that takes half an hour. The twelve
 * files `neonhain-city-drive-<n>.test.ts` each run every twelfth test, side by side; the first
 * test here fails when one of the parts is missing.
 * All of them at once: `npx tsx --test tests/neonhain-city-drive.cases.ts`
 */
const PARTS = 12;
const part = Number(process.env.ALO_NEONHAIN_PART ?? 0);
let count = 0;
function test(name: string, run: () => void | Promise<void>) {
  if (part === 0 || count++ % PARTS === part - 1) nodeTest(name, run);
}
nodeTest("Neonhain Vector: jeder Teil der Prüfungen hat seine Datei", () => {
  assert.ok(Number.isInteger(part) && part >= 0 && part <= PARTS);
  for (let number = 1; number <= PARTS; number++) {
    const file = readFileSync(resolve(`tests/neonhain-city-drive-${number}.test.ts`), "utf8");
    assert.ok(file.includes(`ALO_NEONHAIN_PART = "${number}"`), file);
  }
});

const html = readFileSync(
  resolve(process.cwd(), "private-game-preview/neonhain-city-drive.html"),
  "utf8",
);

const scriptMatch = /<script>(.*)<\/script>/s.exec(html);
const inlineJs = scriptMatch ? scriptMatch[1] : "";

// Every test still creates an independent game and computes its own colliders,
// physics, state, and input. Only the pure static mesh conversion is memoized
// by the exact source bytes. The first boot executes the original conversion;
// subsequent identical city chunks copy the resulting immutable mesh data.
const staticGeometry = new Map<string, unknown>();
let staticGeometryBytes = 0;
const staticGeometryLimit = 256 * 1024 * 1024;
function memoStaticGeometry<T>(kind: string, input: Float32Array, build: () => T): T {
  if (process.env.ALO_NEONHAIN_FULL_GEOMETRY === "1") return build();
  const digest = createHash("sha256")
    .update(new Uint8Array(input.buffer, input.byteOffset, input.byteLength))
    .digest("hex");
  const key = kind + ":" + input.byteLength + ":" + digest;
  if (staticGeometry.has(key)) return structuredClone(staticGeometry.get(key)) as T;
  const result = build();
  const data = result as { packed?: ArrayBuffer; rest?: Float32Array | null };
  const bytes = ArrayBuffer.isView(result)
    ? result.byteLength
    : (data.packed?.byteLength ?? 0) + (data.rest?.byteLength ?? 0);
  if (bytes > 0 && staticGeometryBytes + bytes <= staticGeometryLimit) {
    staticGeometry.set(key, structuredClone(result));
    staticGeometryBytes += bytes;
  }
  return result;
}

test("static geometry memo uses exact bytes and returns independent copies", () => {
  const input = new Float32Array([1, 2, 3]);
  const first = memoStaticGeometry("isolation-proof", input, () => new Float32Array([4, 5]));
  first[0] = 100;
  let builds = 0;
  const second = memoStaticGeometry("isolation-proof", input, () => {
    builds++;
    return new Float32Array([4, 5]);
  });
  assert.equal(second[0], 4);
  second[1] = 500;
  const third = memoStaticGeometry("isolation-proof", input, () => {
    builds++;
    return new Float32Array([4, 5]);
  });
  assert.equal(third[1], 5);
  input[1] = 9;
  const different = memoStaticGeometry("isolation-proof", input, () => {
    builds++;
    return new Float32Array([7, 8]);
  });
  assert.equal(different[0], 7);
  assert.equal(builds, process.env.ALO_NEONHAIN_FULL_GEOMETRY === "1" ? 3 : 1);
});

const cityMeshSource = "fitBend(new Float32Array(city.arrays), 9, 0.16)";
const districtMeshSource = `const vertices = fitBend(arrays instanceof Float32Array ? arrays : new Float32Array(arrays), 11, 0.1);
            const { plain, rest } = splitVertices(vertices), block = { x,z,bounds:blockBounds(vertices),packed:packVertices(plain),rest,floats:null,mesh:null,lastFrame:-1 };`;
assert.equal(inlineJs.split(cityMeshSource).length, 2, "one eager city mesh");
assert.equal(inlineJs.split(districtMeshSource).length, 2, "one eager district mesh");
const sandboxJs = inlineJs
  .replace(
    cityMeshSource,
    `((input) => new Float32Array(__memoStaticGeometry("city", input, () => fitBend(input, 9, 0.16))))(new Float32Array(city.arrays))`,
  )
  .replace(
    districtMeshSource,
    `const input=arrays instanceof Float32Array ? arrays : new Float32Array(arrays);
            const geometry=__memoStaticGeometry("district",input,()=>{
              const vertices=fitBend(input,11,0.1), {plain,rest}=splitVertices(vertices);
              return {bounds:blockBounds(vertices),packed:packVertices(plain),rest};
            });
            const packed=new Uint8Array(new Uint8Array(geometry.packed)).buffer;
            const block={x,z,bounds:{lo:[...geometry.bounds.lo],hi:[...geometry.bounds.hi]},packed,rest:geometry.rest?new Float32Array(geometry.rest):null,floats:null,mesh:null,lastFrame:-1};`,
  );

/**
 * Whitespace-normalisierte HTML-Fassung: Prettier darf lange Zeilen umbrechen,
 * ohne dass Text-Marker (z. B. "Leertaste Handbremse") ihre Bedeutung verlieren.
 */
const htmlFlat = html.replace(/\s+/g, " ");

test("Neonhain Vector: Alo-Branding, CSP und server-only-Marker", () => {
  assert.match(html, /<title>Neonhain Vector — Alo-Spiel<\/title>/);
  assert.match(html, /neonhain-city-drive-server-only-v1/);
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /<h1 id="overlay-title">Neonhain Vector<\/h1>/);
  assert.match(html, /Alo-Spiel · Alo-Konto erforderlich/);
  assert.match(html, /Geschützte Auslieferung/);
  assert.match(html, /Spielstand nur für diese Sitzung/);
});

test("Neonhain Vector: keine externen Assets, kein Netzwerk, kein Speicher-Zugriff", () => {
  assert.doesNotMatch(html, /https?:\/\/|\bfetch\s*\(|XMLHttpRequest|WebSocket/i);
  assert.doesNotMatch(html, /<(?:img|svg|audio|video|iframe)\b|data:image|@font-face/i);
  assert.doesNotMatch(html, /AudioContext|webkitAudioContext|\.play\s*\(/i);
  assert.doesNotMatch(html, /localStorage|sessionStorage|indexedDB/i);
});

test("Neonhain Vector: eigene Welt, Bezirke, HUD und Steuerung sind verankert", () => {
  for (const marker of [
    "Neonhain Vector",
    "Funkwerk",
    "Hafenkante",
    "Lindenring",
    "Kupferviertel",
    "Spiel starten",
    "Weiterfahren",
    "Neu starten",
    "Pause",
    "Grafikqualität",
    "quality-select",
    "car-select",
    "weather-value",
    "Straßenbäume am Blockrand",
    "Respektvoller Abstand",
    "function updatePedestrians",
    "function pedestrianPos",
    "km/h",
    "clock-value",
    "KMH_FACTOR",
    "function spawnSkidMark",
    "function drawSkidMarks",
    "MAX_SKIDMARKS",
    "dynamisches FOV",
    "LANDMARK_BLOCKS",
    "function buildLandmark",
    "Funkturm",
    "Hafenkran",
    "Pavillon",
    "Museum",
    "function initParkedCars",
    "PARKED_COUNT",
    "function checkAchievements",
    "traffic-select",
    "Verkehrsdichte",
    "function initTraffic",
    "sanftes Lenken",
    "version-banner",
    "Ausbau-Stand: Runde 28",
    "Ehrliche Grenzen: keine Musik",
    "Auto (empfohlen)",
    "function pickAutoScale",
    "function rainSpawnCount",
    "Erfolg: ",
    "final-distance",
    "final-top",
    "final-crashes",
    "final-playtime",
    "Top-Tempo",
    "Kollisionen",
    "Spielzeit",
    "Kaito EV",
    "Komet GT",
    "Transit 5",
    "function buildCity",
    "function updateCar",
    "function updateTraffic",
    "function updateParticles",
    "function spawnParticles",
    "function chooseNextWaypoint",
    "function routeHeadings",
    "function updateMissionRoute",
    "Fahre nach",
    "NEONBAY-Port",
    "function nbSat",
    "const NB_MFy",
    "const TRAFFIC_COUNT = 8",
    "Gegenseitig-Vermeidung",
    "function resetCarOnRoad",
    "function mat4Tilt",
    "buildTrafficCar",
    "Recast Navigation",
    "Effekseer",
    "Leertaste Handbremse",
    "key-handbrake",
    "function drawMinimap",
    "function placeMarker",
    "mulberry32",
    "speed-value",
    "state-value",
    "score-value",
    "mission-value",
    "minimap",
    "webglcontextlost",
    "touch",
  ]) {
    assert.ok(htmlFlat.includes(marker), `Spielfeature sollte enthalten sein: ${marker}`);
  }
});

test("Neonhain Vector: Inline-Skript ist gültiges JavaScript", () => {
  assert.ok(inlineJs.length > 1000, "das Spiel sollte ein echtes Inline-Skript haben");
  new vm.Script(inlineJs, { filename: "neonhain-city-drive-inline.js" });
});

/**
 * Logik-Smoke-Test: Das Spiel-Skript läuft in einer vm-Sandbox mit DOM-/GL-Stubs.
 * Bewiesen wird echte Fahrphysik: Beschleunigung bewegt das Auto, Kollisionen
 * drücken es aus Gebäuden heraus, und Checkpoints erhöhen den Punktestand.
 */
type DestinationPoint = { x: number; z: number };
type FinderVehicle = DestinationPoint & { vehicleIdentity: number; model: string };
type Destination = DestinationPoint & { id: string; name: string; tags: string };
type TrialPose = { x: number; z: number; height: number };
type TrialRing = { x: number; z: number; y: number; nx: number; nz: number };

function runGameSandbox(
  mapDraw: { position?: number[]; rotation?: number; labels?: string[] } = {},
) {
  const classList = () => {
    const set = new Set<string>();
    return {
      add: (name: string) => set.add(name),
      remove: (name: string) => set.delete(name),
      toggle: (name: string) => (set.has(name) ? set.delete(name) : set.add(name)),
      contains: (name: string) => set.has(name),
    };
  };
  const glStub = {
    ARRAY_BUFFER: 34962,
    BACK: 1029,
    BLEND: 3042,
    COLOR_BUFFER_BIT: 16384,
    COMPILE_STATUS: 35713,
    CULL_FACE: 2884,
    DEPTH_BUFFER_BIT: 256,
    DEPTH_TEST: 2929,
    FLOAT: 5126,
    FRAGMENT_SHADER: 35632,
    LINK_STATUS: 35714,
    ONE_MINUS_SRC_ALPHA: 771,
    SRC_ALPHA: 770,
    STATIC_DRAW: 35044,
    TRIANGLES: 4,
    VERTEX_SHADER: 35633,
    createShader: () => ({}),
    shaderSource: () => {},
    compileShader: () => {},
    getShaderParameter: () => true,
    getShaderInfoLog: () => "",
    createProgram: () => ({}),
    attachShader: () => {},
    linkProgram: () => {},
    getProgramParameter: () => true,
    getProgramInfoLog: () => "",
    getAttribLocation: () => 0,
    getUniformLocation: () => ({}),
    createBuffer: () => ({}),
    deleteBuffer: () => {},
    bindBuffer: () => {},
    bufferData: () => {},
    enableVertexAttribArray: () => {},
    vertexAttribPointer: () => {},
    useProgram: () => {},
    uniform1i: () => {},
    uniform1f: () => {},
    uniform2f: () => {},
    uniform3f: () => {},
    uniformMatrix4fv: () => {},
    viewport: () => {},
    enable: () => {},
    disable: () => {},
    clearColor: () => {},
    clear: () => {},
    depthMask: () => {},
    blendFunc: () => {},
    blendFuncSeparate: () => {},
    cullFace: () => {},
    drawArrays: () => {},
  };
  const ctx2dStub = {
    fillStyle: "",
    fillRect: () => {},
    strokeRect: () => {},
    stroke: () => {},
    clearRect: () => {},
    beginPath: () => {},
    closePath: () => {},
    setLineDash: () => {},
    stroke: () => {},
    arc: () => {},
    fill: () => {},
    moveTo: () => {},
    lineTo: () => {},
    save: () => {},
    restore: () => {},
    translate: (x: number, y: number) => {
      mapDraw.position = [x, y];
    },
    rotate: (angle: number) => {
      mapDraw.rotation = angle;
    },
    drawImage: () => {},
    fillText: (label: string) => mapDraw.labels?.push(label),
    font: "",
    textAlign: "",
  };
  const makeElement = (id: string) => ({
    id,
    textContent: "",
    hidden: false,
    value: id === "quality-select" ? "0.85" : "",
    width: 300,
    height: 300,
    style: {},
    dataset: {},
    querySelectorAll: () => [],
    focus: () => {},
    setAttribute: () => {},
    append: () => {},
    appendChild: () => {},
    replaceChildren: () => {},
    classList: classList(),
    addEventListener: () => {},
    getContext(type: string) {
      if (type === "2d") return ctx2dStub;
      return id === "scene" ? glStub : null;
    },
  });
  const documentStub = {
    hidden: false,
    querySelectorAll: () => [],
    body: { classList: classList() },
    getElementById: (id: string) => makeElement(id),
    createElement: () => makeElement("offscreen"),
    addEventListener: () => {},
  };
  const context = {
    document: documentStub,
    window: {
      addEventListener: () => {},
      matchMedia: () => ({ matches: false }),
      devicePixelRatio: 1,
    },
    navigator: {},
    atob,
    performance: { now: () => 0 },
    requestAnimationFrame: () => 0,
    console,
    __memoStaticGeometry: memoStaticGeometry,
    globalThis: {},
  };
  context.globalThis = context;
  const exposure =
    "\n;globalThis.__game  = { NATURAL_COAST, coastWidth, coastHeight, coastPoint, naturalCoastAt, coastRailEntries, freshSafeGarage,stepSafeGarage,safeGarageShape,NEON_COLLISION_LANES,runCollisionCorridor, albumPhotoDimensions,requestAlbumPhoto,removeAlbumPhoto, neonPhotoAlbum, districtStreamReport,districtShouldEvict, NEON_BEGINNER_GUIDES,chooseBeginnerGuide,shiftBeginnerGuide,markGuideDestination,getGuideIndex:()=>neonGuideIndex, parseCosmeticPackage, validCustomCheckpoint,appendCustomCheckpoint,removeCustomCheckpoint,startCustomRoute,stepCustomRoute,stopCustomRoute,routeEditorPoints, NEON_DISTRICT_TOURS,startDistrictTour,stepDistrictTour,districtTourTarget,districtToursFinished, NEON_WEEKEND_EVENTS,weekendEventState,markWeekendEvent,getNeonWeekday:()=>neonWeekday,getWeekendDestination:()=>personalDestination, NEON_AUTOCROSS,startAutocross,autocrossGate,autocrossOpponent,stepAutocross,getAutocross:()=>autocross, NEON_DRIVE_SCHOOL,startDriveSchool,schoolGate,stepDriveSchool,getDriveSchool:()=>driveSchool, buildLongUtility,utilityDriveShape,cockpitProfile,cockpitCameraGoal,cockpitInteriorArrays,changeCockpit,cockpitViewAllowed, NEON_BIKE_RACKS,isNeonBike,buildBikeModel, vehicleWear,registerWearSide,getWearBias:()=>wearBias, chooseTireProfile,activeTireProfile,tireMarkArrays,tireSurfaceResponse, changeDriveAssist,assistResponse,driveAssistCurrent:()=>activeDriveAssist, drivetrainClass,drivetrainResponse, makeWheelTravel,integrateWheelTravel,terrainPose,wheelHeightTravel, NEON_FLOOD_WATCH,startFloodWatch,floodClosureAt,stepFloodWatch,finishFloodWatch, NEON_GUEST_SCENES,startGuestDrive,guestTarget,advanceGuestDrive,hearGuestScene,getGuestDrive:()=>guestDrive, NEON_RECOVERY,startRecoveryJob,recoveryTarget,recoveryAction,useRecoveryAction,stepRecoveryTow,getRecoveryJob:()=>recoveryJob, normalizeMissionPlan,missionPlanHoldReason,updateMissionPlan,resetMissionPlan,activateMissionPlan,missionPlanCurrentRoute:()=>personalRouteProfile, NEON_STORM_RIDE,startStormRide,stormRideTarget,stormRideAction,stepStormRide,useStormRide, NEON_CITY_CHAPTERS,startCityChapters,chooseCityChapter,cityChapterTarget,useCityChapterAction, NEON_MUSEUM_OBJECTS,seenMuseumPieces,nearbyMuseumPiece,setNextMuseumTarget,readMuseumPiece,hearMuseumPiece,updateOldTownHud, NEON_PORT_FREIGHT,NEON_FREIGHT_PORTS,portFreightTarget,startPortFreight,freightAction,usePortFreight, NEON_KITCHEN_ROUTES,startKitchenJob,kitchenJobTarget,useKitchenAction, NEON_SECOND_BRIDGE,secondBridgeLane, NEON_ROOF_DECKS,nearbyRoofLift,useRoofLift,stepRoofLift,roofLiftHeight,roofWalkable,toggleRoofVehicle:toggleVehicle, NEON_SHORT_TOURS,tourLength,tourPoints, NEON_FREIGHT_YARD,nearFreightBay,yardDriveLeg, NEON_FISH_VILLAGE,fishVillageWater, FISH_VILLAGE_HOST, NEON_OLD_TOWN_NEIGHBORS,oldTownNeighborNear,speakOldTownNeighbor, NEON_SCENIC_HILLS,scenicRoadPoint,scenicHillsHeight,oldTownFootLeg,oldTownWalkHeight,NEON_OLD_TOWN_PARKING, oldTownAddresses,renderAddressPlaque, NEON_OLD_TOWN,oldTownInteriorAt, NEON_AMPHIBIAN_PAD,stepNeonAmphibian,amphibianLandingReady,useNeonAmphibian, NEON_CAR_FERRY_STOPS, carFerryPose, useCarFerry, safeCarFerryExit, updateEmptyCarFerry, NEON_TRAIN_STOPS,useNeonTrain,canExitNeonTrain,trainRidePose,updateEmptyNeonTrain, NEON_BUS_STOPS,NEON_BUS_LINES,boardNeonBus,exitNeonBus,neonBusRidePose, NEON_CABLE_STATIONS,NEON_CABLE_SECONDS,cablePose,cableDeckContains,useNeonCable,getCableDeck:()=>cableDeck, NEON_LAUNCH_SPECS,NEON_LAUNCH_DOCKS,stepNorthLaunch,useNorthLaunch,northLaunchMooring, northLaunchWater,currentCruisePose, captureNeonhainSave,restoreNeonhainSave, NEON_HOME_BAYS,homeBayOccupant,homeBayFor, activityCameraFov,activityWalkingSpeed,activityLampRange,setActivityGear, normalizeWorkshopStyle,buildSeatSample,commitWorkshop,discardWorkshop,setHomeFurniture, homeFurnitureAnchor, placedHomeFurniture, activateVehicle, driveTuningSpec, setDriveTuning, getDriveGrassLoss:()=>driveGrassLoss, finishDistrictGoal, serviceBudget, districtStanding, useEastVenue, homeStartPlan, safeHomeParking, placeHomeStart, startFromHome, getRememberedHome: ()=>rememberedHomeStart, MARKET_CAFE_DETOUR, SUN_PARKING, sunParkingStatus, cityDetourNotice, SPORT_HALL, SPORT_RUN, sportAct, updateSportRun, getSportRun: ()=>sportRun, getSportResult: ()=>sportResult, eastServiceTraffic, initEastServices, eastServiceDistance, roleFerryPose, eastTrafficPeriod, eastTrafficDayTargets, adjustEastDayTraffic, initEastTraffic, EAST_TRAFFIC_DAY, SUN_ARCADE, arcadeShopIndex, nearArcadeLift, arcadeUpperCanStand, useArcadeLift, previewArcadeShop, selectHotelFloor, nearHotelLift, hotelWalkCanStand, PROMENADE_HOTEL, HOTEL_LEVELS, worldWindAt, graphicsResumePhase, makeServiceBudget, bookService, discoverVehicle, makePierSignals, enterPierSignal, pierArcadeActionLabel, QUAY_WALK_ENTRY, makeGolfRound, golfStroke, nextGolfHole, makeBasketRound, basketAimPoint, basketRoundEnded, basketThrow, makeAirportTrial, rememberTrialGhost, storeTrialGhost, readTrialGhost, planePaint, planeLiveries, getPlaneMesh, buildApronPlane, buildPromenadeDisplay, isCafeInterior, groundHeight, reportArcadeIncident, updateArcadeAlert, testPedestrianContact, chooseNextWaypoint, buildRestaurant, RESTAURANT_TABLES, advanceWorldClock, selectedDayCycle, gameClockText, sunDirectionAt, twilightAt, dayCycleSelect, meadowDetailArrays, buildLindenSedan, walkFrame, limbKick, trafficProfile, TRAFFIC_COLORS, CRUISE_SECONDS, CRUISE_DOCK, cruisePose, canBoardCruise, useHarborCruise, updateHarborCruise, NORTH_QUAY, QUAY_WALK_ENTRY, QUAY_WALK_STOPS, northQuayWalkable, startQuayTour, quayTourTarget, updateQuayTour, WORLD_HALF, WATER_LEVEL, HARBOR_BOATS, harborBob, cityMapCoord, RELAY_PICKUP, RELAY_DELIVERY, startFunkwerkStory, updateFunkwerkStory, storyTarget, STORY_PARK, STORY_DESK, startHarborStory, updateHarborStory, storyDronePoint, hitStoryDrone, walkingCameraGoal, walkingYawFromDrag, CITY_PLACES, PARKING_BAY, parkingAlignment, toggleParkingChallenge, updateParkingChallenge, nearestCityPlace, fuelAfterDistance, useCityPlace, updateWorkshop, updateFuelService, updateGarageDoor, serviceTiming, garageGate, garageMenu, buildCity, drawMapRoute, applyImpactDamage, grassBlendAt, parkPatches: city.parkPatches, rearSignals, markerArrays, checkpointOpacity, dockBeaconVisibility, buildMarker, MARKER_RADIUS, missionHudLabel, missionStageCount, stableDistrictSide, updateHud, missionKind, toggleVehicle, updateWalking, flashPulse, walkCanStand, dismountedNpcs, steeringFromTouch, joystickAxes, oneHandThrottle, remapGamepadButton, readStandardGamepad, steeringGain, selectedRenderScale, cameraShakeStrength, keyboardMenuAction, setMotionPreference, shouldReduceMotion, cameraPanAmount, cameraLookAhead, resetRun: restartGame, renderSize, trafficMeshes, rollWheel, wheelLocalMatrix, buildCar, buildTrafficCar, VERTEX_FLOATS, updateCar, updateTraffic, trafficNeedsBrake, updateParticles, resetCarOnRoad, state, colliders: city.colliders, roadCenters, trafficCars, particles, routeHeadings, lanePoint, nbSat, NB_MFy, districtName, placeMarker, updateMissionRoute, placeRepairKits, collectRepairKits, repairKits, applyCar, CARS, get carAccel() { return carAccel; }, skyColorFor, daynessFor, rainGripFactor, initPedestrians, updatePedestrians, pedestrianPos, pedestrianHeading, pedestrianPose, pedestrians, KMH_FACTOR, spawnSkidMark, updateSkidMarks, skidMarks, skidAlpha, initParkedCars, parkedCars, LANDMARK_BLOCKS, ACHIEVEMENTS, checkAchievements, unlockedAchievements, initTraffic, trafficTargetCount, pickAutoScale, rainSpawnCount, get missionRoute() { return missionRoute; } };";
  const graphics =
    "\n;Object.assign(globalThis.__game, { stepArcadeFlight, setMapStyle, mapRouteInk, setPersonalRouteProfile, personalStops, addPersonalWaypoint, renamePersonalWaypoint, movePersonalWaypoint, removePersonalWaypoint, worldLayerPoints, setMapLayerVisibility, lastFinderVehicle, trackedFinderVehicle, setFinderFollow, markLastFinderVehicle, clearFinderVehicle, vehicleFinderMatches, getActiveVehicleIdentity: () => activeVehicleIdentity, suspendQuayTour, REGIONAL_STRIPS, parkedPlanePose, regionalStripAvailable, cyclePlaneDestination, airportDestination, destinationCatalog, findDestinations, routeToPersonalDestination, setPersonalDestination, getPersonalDestination: () => personalDestination, stepPlaneFlight, startAirportTrial, airportTrialCourse, trialRingCrossed, getAirportTrialBest: () => airportTrialBestTime, trackedMapProjection, eastMapX, eastMapZ, AIRPORT_PLANES, PLANE_RUNWAY, EAST_COURTYARD_X, EAST_COURTYARD_Z, EAST_CROSSING_X, buildEastCrossing, EAST_STREET_STOPS, EAST_STREET_WALKERS, eastWalkerPose, CHANNEL_VESSELS, channelVesselPose, eastTraffic, initEastTraffic, eastRoadPose, EAST_ROAD_LOOPS, motorwayBoost, activateVehicle, EAST_VENUES, eastVenueAt, updateEastFlight, requestArcadeLanding, recoverPlayer, AIRPORT_HELIPAD, WELLEN_HELIPAD, getAirFlight: () => airFlight, getAirportDelivery: () => airportDelivery, getEastOutfit: () => eastOutfit, getEastDesignSelection: () => eastDesignSelection, nightGlowStrength, createNightGlow, facadeBounds, drawMinimap, startDockJob, updateDockJob, dockJobActionLabel, DOCK_JOB_PICKUP, DOCK_JOB_DROP });";
  const lighting =
    "\n;Object.assign(globalThis.__game, { GARDEN_LAWNS, bendPoint, unbendPoint, bendSlope, bendHeading, fitBend, courseMark, keepCourse, roadCenters, applyHudSize, hud, shadowView, chaseFraming, blockVisible, blockBounds, crossingKit, crossingBlocks, shopFront, rowHouse, playerPedestrianMesh, pedestrianMeshes });";
  const flight =
    "\n;Object.assign(globalThis.__game, {onSkyline,skylineGround,roofBoxes,roofsNear,vectorInside,vectorSurface,groundHeight,vectorLand,footView,footYaw,turnFoot,footCamera,syncInput,updateWalking,ENTERED:[...EAST_VENUES,SPORT_HALL,SUN_ARCADE,...NEON_OLD_TOWN.halls],heldKeys,moveVector,launchVector,stepVector,vectorPower,vectorLanding,vectorBearing,vectorTarget,vectorDistance,togglePause,flight:()=>vectorFlight});";
  vm.runInNewContext(sandboxJs + exposure + graphics + lighting + flight, context, {
    filename: "neonhain-city-drive-sandbox.js",
  });
  type SunView = { x: number; z: number; dx: number; dz: number };
  type Bounds = { lo: number[]; hi: number[] };
  type PedestrianMesh = { vertices: Float32Array; count: number };
  return context.__game as {
    playerPedestrianMesh: (variant: number, step: number) => PedestrianMesh;
    pedestrianMeshes: PedestrianMesh[][];
    setPersonalRouteProfile: (style: string) => boolean;
    keyboardMenuAction: (key: string, inGameSurface: boolean) => string | null;
    setMotionPreference: (key: string, value: boolean) => boolean;
    shouldReduceMotion: (key: string, system?: boolean) => boolean;
    cameraPanAmount: (dt: number, rapid: boolean, changed: boolean, reduce: boolean) => number;
    setMapStyle: (style: string) => boolean;
    mapRouteInk: (
      personal: boolean,
      highContrast: boolean,
    ) => {
      dashes: number[];
      edge: string;
      edgeWidth: number;
      color: string;
      width: number;
    };
    chaseFraming: (speed: number, aspect: number) => { distance: number; height: number };
    sunDirectionAt: (t: number) => number[];
    shadowView: (previous: SunView | null, x: number, z: number, dir: number[]) => SunView;
    blockVisible: (b: Bounds, m: number[], mirror?: boolean) => boolean;
    blockBounds: (v: number[]) => Bounds;
    crossingKit: (index: number) => number[];
    crossingBlocks: () => Array<{
      bounds: Bounds;
      x: number;
      z: number;
      model: number[];
      mesh: unknown;
    }>;
    shopFront: (
      mesh: number[],
      x: number,
      z: number,
      width: number,
      sign: number,
      style: number,
      sideWall: boolean,
    ) => void;
    rowHouse: (
      mesh: number[],
      colliders: unknown[],
      x: number,
      z: number,
      wall: string,
      roof: string,
      accent: string,
    ) => void;
    drawMinimap: (overview?: boolean) => void;
    eastMapX: (x: number) => number;
    eastMapZ: (z: number) => number;
    GARDEN_LAWNS: number[][];
    bendPoint: (x: number, z: number) => [number, number];
    unbendPoint: (x: number, z: number) => [number, number];
    bendSlope: (x: number, z: number) => [number, number, number, number];
    bendHeading: (x: number, z: number, heading: number) => number;
    fitBend: (source: Float32Array, limit: number, error: number) => Float32Array;
    courseMark: () => { x: number; z: number };
    keepCourse: (mark: { x: number; z: number }) => void;
    roadCenters: number[];
    trackedMapProjection: (
      x: number,
      z: number,
      scale: number,
    ) => {
      x: (worldX: number) => number;
      z: (worldZ: number) => number;
    };
    EAST_VENUES: Array<{
      x: number;
      z: number;
      width: number;
      depth: number;
      facing: number;
      kind: string;
      id: string;
    }>;
    eastVenueAt: (x: number, z: number) => { id: string } | null;
    CHANNEL_VESSELS: Array<{ type: string; size: number }>;
    channelVesselPose: (
      v: { type: string; size: number },
      t: number,
    ) => { x: number; z: number; fx: number; fz: number; yaw: number };
    EAST_COURTYARD_X: number[];
    EAST_COURTYARD_Z: number;
    EAST_CROSSING_X: number[];
    buildEastCrossing: (arr: number[], x: number, side: number) => void;
    EAST_STREET_STOPS: Array<[number, number, string]>;
    EAST_STREET_WALKERS: number[][];
    eastWalkerPose: (
      walker: number[],
      day: number,
      quiet?: boolean,
    ) => { x: number; z: number; heading: number; activity: string; moving: boolean };
    getEastOutfit: () => number;
    getEastDesignSelection: () => number;
    eastTraffic: Array<{
      x: number;
      z: number;
      heading: number;
      speed: number;
      progress: number;
      loop: { length: number; cruise: number };
      boardWait?: number;
    }>;
    initEastTraffic: (level: number, player?: { x: number; z: number } | null) => void;
    EAST_ROAD_LOOPS: Array<{ length: number; cruise: number; corner: number }>;
    eastRoadPose: (
      loop: { length: number },
      at: number,
    ) => { x: number; z: number; heading: number; limit: number };
    applyHudSize: (part: string, size: string) => boolean;
    hud: { dataset: Record<string, string> };
    lanePoint: (nodeX: number, nodeZ: number, heading: number) => { x: number; z: number };
    motorwayBoost: (x: number, z: number, forwardX: number) => number;
    activateVehicle: (model: string, color: string) => void;
    AIRPORT_PLANES: Array<{ id: string; x: number; z: number; heading: number; hull: object }>;
    PLANE_RUNWAY: { x: number; z: number };
    AIRPORT_HELIPAD: { x: number; z: number; heading: number };
    WELLEN_HELIPAD: { x: number; z: number; heading: number };
    startAirportTrial: () => boolean;
    getAirportTrialBest: () => number | null;
    airportTrialCourse: (pad: { id: string }) => TrialRing[];
    trialRingCrossed: (a: TrialPose, b: TrialPose, ring: TrialRing) => boolean;
    getAirFlight: () =>
      | (TrialPose & {
          kind?: string;
          speed: number;
          heading: number;
          stage: string;
          trial?: {
            course: TrialRing[];
            next: number;
            elapsed: number;
            lockedFinish: number | null;
          } | null;
        })
      | null;
    getAirportDelivery: () => string;
    updateEastFlight: (dt: number) => void;
    cyclePlaneDestination: () => boolean;
    airportDestination: () => { name: string; x: number; z: number };
    REGIONAL_STRIPS: {
      id: string;
      name: string;
      x: number;
      z: number;
      pad: DestinationPoint;
      service: DestinationPoint;
    }[];
    parkedPlanePose: (plane: object) => DestinationPoint;
    regionalStripAvailable: (strip: object, plane: object) => boolean;
    worldLayerPoints: (layer: string) => DestinationPoint[];
    setMapLayerVisibility: (layer: string, value: boolean) => boolean;
    destinationCatalog: () => Destination[];
    personalStops: { place: Destination; name: string }[];
    addPersonalWaypoint: (place: Destination) => boolean;
    renamePersonalWaypoint: (index: number, name: string) => boolean;
    movePersonalWaypoint: (index: number, offset: number) => boolean;
    removePersonalWaypoint: (index: number) => boolean;
    lastFinderVehicle: () => FinderVehicle | null;
    setFinderFollow: (enabled: boolean) => void;
    trackedFinderVehicle: () => FinderVehicle | null;
    markLastFinderVehicle: () => boolean;
    clearFinderVehicle: () => void;
    vehicleFinderMatches: (query: string, car: FinderVehicle | null) => boolean;
    getActiveVehicleIdentity: () => number;
    findDestinations: (query: string) => Destination[];
    routeToPersonalDestination: (
      from: DestinationPoint,
      to: DestinationPoint,
      profile?: "short" | "fast" | "scenic",
    ) => DestinationPoint[];
    setPersonalDestination: (destination: Destination | null) => void;
    getPersonalDestination: () => Destination | null;
    stepArcadeFlight: (
      flight: object,
      drive: number,
      turn: number,
      dt: number,
      heightInput?: number,
    ) => string;
    stepPlaneFlight: (
      flight: object,
      drive: number,
      turn: number,
      dt: number,
      height?: number,
    ) => string;
    recoverPlayer: () => void;
    startDockJob: () => boolean;
    updateDockJob: (dt: number) => void;
    dockJobActionLabel: () => string | null;
    DOCK_JOB_PICKUP: { x: number; z: number };
    DOCK_JOB_DROP: { x: number; z: number };
    nightGlowStrength: (day: number, scale: number) => number;
    createNightGlow: () => unknown;
    facadeBounds: Array<{ x: number; z: number; bounds: number[] }>;
    meadowDetailArrays: () => number[];
    buildLindenSedan: (color: string, includeWheels?: boolean) => number[] | null;
    walkFrame: (phase: number, moving: boolean) => number;
    limbKick: (phase: number, moving: boolean) => { reach: number; lift: number };
    trafficProfile: (color: string) => string;
    TRAFFIC_COLORS: string[];
    CRUISE_SECONDS: number;
    CRUISE_DOCK: { x: number; z: number };
    cruisePose: (elapsed: number) => { x: number; z: number; yaw: number };
    canBoardCruise: () => boolean;
    useHarborCruise: () => boolean;
    updateHarborCruise: (dt: number) => boolean;
    NORTH_QUAY: { x: number; z: number };
    QUAY_WALK_ENTRY: { x: number; z: number };
    QUAY_WALK_STOPS: Array<{ x: number; z: number }>;
    northQuayWalkable: (x: number, z: number) => boolean;
    startQuayTour: () => boolean;
    suspendQuayTour: () => boolean;
    quayTourTarget: () => { x: number; z: number } | null;
    updateQuayTour: () => boolean;
    NATURAL_COAST: Array<{
      id: string;
      axis: "x" | "z";
      edge: number;
      sign: number;
      from: number;
      to: number;
      peak: number;
      ridge: number;
      guard: boolean;
    }>;
    coastWidth: (side: unknown, t: number) => number;
    coastHeight: (side: unknown, t: number, d: number) => number;
    coastPoint: (side: unknown, t: number, u: number) => number[];
    naturalCoastAt: (x: number, z: number, margin?: number) => { height: number } | null;
    coastRailEntries: (side: unknown) => number[];
    WORLD_HALF: number;
    WATER_LEVEL: number;
    HARBOR_BOATS: Array<{ x: number; z: number; type: string }>;
    harborBob: (
      time: number,
      index: number,
      motionOff: boolean,
    ) => { rise: number; roll: number; pitch: number };
    cityMapCoord: (v: number) => number;
    RELAY_PICKUP: { x: number; z: number };
    RELAY_DELIVERY: { x: number; z: number };
    startFunkwerkStory: () => boolean;
    updateFunkwerkStory: (dt: number) => boolean;
    storyTarget: () => { x: number; z: number } | null;
    STORY_PARK: { x: number; z: number };
    STORY_DESK: { x: number; z: number };
    startHarborStory: () => boolean;
    updateHarborStory: (dt: number) => void;
    storyDronePoint: (
      drone: { x: number; z: number; i: number },
      elapsed?: number,
    ) => {
      x: number;
      z: number;
      y: number;
    };
    hitStoryDrone: (x: number, z: number) => boolean;
    walkingCameraGoal: (
      x: number,
      z: number,
      heading: number,
    ) => { position: number[]; look: number[] };
    walkingYawFromDrag: (delta: number) => number;

    PARKING_BAY: { x: number; z: number; heading: number };
    parkingAlignment: (
      x: number,
      z: number,
      heading: number,
      speed: number,
    ) => { centered: boolean; straight: boolean; still: boolean; ready: boolean };
    toggleParkingChallenge: () => boolean;
    updateParkingChallenge: (dt: number) => boolean;
    CITY_PLACES: Array<{ id: string; kind: string; x: number; z: number; radius: number }>;
    nearestCityPlace: (x: number, z: number) => { id: string } | null;
    fuelAfterDistance: (fuel: number, meters: number) => number;
    useCityPlace: () => boolean;
    updateWorkshop: (dt: number) => boolean;
    updateFuelService: (dt: number) => boolean;
    updateGarageDoor: (dt: number) => void;
    serviceTiming: (progress: number) => boolean;
    garageGate: { x0: number; x1: number; z0: number; z1: number };

    garageMenu: { open: boolean };

    buildCity: () => {
      chunks: Array<{ x: number; z: number; arrays: number[]; scope?: string }>;
      parkPatches: Map<number, { cx: number; cz: number; half: number }>;
    };
    drawMapRoute: (
      ctx: CanvasRenderingContext2D,
      route: Array<{ x: number; z: number }> | null,
      toMap: (v: number) => number,
    ) => void;
    applyImpactDamage: (amount: number) => void;
    grassBlendAt: (x: number, z: number) => number;
    parkPatches: Map<number, { cx: number; cz: number; half: number }>;
    rearSignals: (
      speed: number,
      reverseHold: number,
      input: { gas?: boolean; brake?: boolean; handbrake?: boolean },
    ) => [number, number];
    markerArrays: number[];
    checkpointOpacity: (ms: number, reduced: boolean) => number;
    dockBeaconVisibility: (distance: number) => number;
    buildMarker: (radius: number, includeBeam: boolean) => number[];
    MARKER_RADIUS: number;
    missionHudLabel: () => string;
    cameraLookAhead: (
      previous: number,
      forwardSpeed: number,
      onFoot: boolean,
      dt: number,
    ) => number;
    missionStageCount: (kind: string) => number;
    missionKind: (number: number) => string;
    steeringFromTouch: (x: number, left: number, width: number) => number;
    steeringGain: (mode: string) => number;
    selectedRenderScale: (s: string, dpr: number, cores: number) => number;
    cameraShakeStrength: (s: number, reduce: boolean) => number;
    resetRun: () => void;
    renderSize: (width: number, height: number, dpr: number) => [number, number];
    trafficMeshes: Map<string, unknown>;
    rollWheel: (angle: number, velocity: number, dt: number) => number;
    wheelLocalMatrix: (sign: number, axle: number, steer: number, angle: number) => number[];
    buildCar: (color: string, id: string, includeWheels?: boolean) => number[];
    buildTrafficCar: (color: string) => number[];
    VERTEX_FLOATS: number;
    updateCar: (dt: number) => void;
    launchVector: (mission: boolean) => void;
    stepVector: (dt: number) => void;
    vectorPower: () => void;
    vectorLanding: () => void;
    vectorTarget: () => { x: number; z: number; y: number };
    vectorBearing: (p: { x: number; z: number }) => number;
    vectorDistance: (p: { x: number; z: number; y: number }) => number;
    togglePause: () => void;
    onSkyline: (x: number, z: number, margin?: number) => boolean;
    skylineGround: (x: number, z: number) => number;
    roofBoxes: Array<{
      x0: number;
      x1: number;
      z0: number;
      z1: number;
      top: number;
      round?: number;
      y0?: number;
    }>;
    vectorInside: (x: number, y: number, z: number, r?: number) => unknown;
    vectorSurface: (x: number, z: number, feet: number) => number;
    footView: { yaw: number; pitch: number; speed: number };
    footYaw: () => number;
    turnFoot: (turn: number, tilt?: number) => void;
    footCamera: () => { position: number[]; look: number[] };
    syncInput: () => void;
    ENTERED: Array<{ x: number; z: number; width: number; depth: number }>;
    heldKeys: Set<string>;
    flight: () => {
      stage: string;
      time: number;
      mission: string;
      mode: string;
      y: number;
      altitude: number;
      speed: number;
      swings: number;
      nextEvent: number;
      targets: Array<{ x: number; y: number; z: number }>;
      event: {
        kind: string;
        step: number;
        points: Array<{ x: number; y: number; z: number }>;
      } | null;
    } | null;
    toggleVehicle: () => void;
    state: {
      onFoot: boolean;
      lastVehicle: unknown;
      phase: string;
      x: number;
      z: number;
      heading: number;
      speed: number;
      damage: number;
      fuel: number;
      repairTime: number;
      garageLift: number;
      cruise: { elapsed: number } | null;
      dockJob: {
        stage: string;
        elapsed: number;
        shield: number;
        drones: Array<{ x: number; z: number; i: number; enabled: boolean }>;
      };
      quayTour: { active: boolean; stop: number; suspended: boolean };
      quayFerryComplete: boolean;
      relay: { stage: string; hold: number; harborRestored: boolean };
      story: {
        stage: string;
        shield: number;
        drones: Array<{ x: number; z: number; i: number; enabled: boolean }>;
      };
      parkingRun: { hold: number; elapsed: number } | null;
      parkingBest: number | null;
      analogSteer?: number | null;
      score: number;
      checkpoints: number;
      marker: { x: number; z: number };
      input: {
        gas: boolean;
        brake: boolean;
        left: boolean;
        right: boolean;
        handbrake: boolean;
      };
      vx: number;
      vz: number;
      roll: number;
      pitch: number;
      streak: number;
      missionClock: number;
      missionLimit: number | null;
      carId: string;
      timeOfDay: number;
      weather: string;
      weatherClock: number;
      shake: number;
      distance: number;
      cleanStreak: number;
      cargoDamage: number;
      missionKind: string;
      missionLeg: number;
      missionStartDamage: number;
      toastTimer: number;
      steerSmooth: number;
      stats: { topSpeed: number; crashes: number; playTime: number };
    };
    colliders: Array<{ x0: number; x1: number; z0: number; z1: number; vehicleOnly?: boolean }>;
    roadCenters: number[];
    trafficCars: Array<{
      x: number;
      z: number;
      heading: number;
      waypoint: { x: number; z: number };
      waypointHeading: number;
      speed: number;
      target: number;
      stopTimer: number;
      route: Array<number> | null;
      routeIndex: number;
    }>;
    routeHeadings: (fromI: number, fromJ: number, toI: number, toJ: number) => Array<number> | null;
    nbSat: (
      a: { x: number; z: number; h: number; hl: number; hw: number },
      b: { x: number; z: number; h: number; hl: number; hw: number },
    ) => { n: [number, number]; d: number } | null;
    NB_MFy: (a: number) => number;
    districtName: (x: number, z: number) => string;
    placeMarker: (random?: () => number) => void;
    updateMissionRoute: (dt: number) => void;
    readonly missionRoute: Array<{ x: number; z: number }> | null;
    placeRepairKits: () => void;
    collectRepairKits: () => void;
    repairKits: Array<{ x: number; z: number }>;
    applyCar: () => void;
    CARS: Record<
      string,
      { name: string; accel: number; turn: number; grip: number; color: string }
    >;
    readonly carAccel: number;
    worldWindAt: (
      time: number,
      rain: boolean,
      still?: boolean,
    ) => { x: number; z: number; strength: number };
    updateTraffic: (dt: number) => void;
    trafficNeedsBrake: (ahead: number, lateral: number, closingSpeed: number) => boolean;
    updateParticles: (dt: number) => void;
    resetCarOnRoad: () => void;
    particles: Array<{ kind: string; life: number; maxLife: number }>;
    initPedestrians: () => void;
    updatePedestrians: (dt: number) => void;
    pedestrians: Array<{
      colorIdx: number;
      i: number;
      j: number;
      edge: number;
      t: number;
      speed: number;
      stepPhase: number;
      moving: boolean;
    }>;
    pedestrianPos: (p: { i: number; j: number; edge: number; t: number }) => {
      x: number;
      z: number;
    };
    pedestrianHeading: (p: { edge: number; t: number }) => number;
    pedestrianPose: (p: { moving: boolean; stepPhase: number }) => number;
  };
}

test("Neonhain Vector: Gas gibt Speed und bewegt das Auto vorwärts", () => {
  const { updateCar, state } = runGameSandbox();
  state.phase = "running";
  const startX = state.x;
  const startZ = state.z;
  state.input.gas = true;
  updateCar(0.5);
  updateCar(0.5);
  assert.ok(state.speed > 0, "Gas muss Speed aufbauen");
  const moved = Math.hypot(state.x - startX, state.z - startZ);
  assert.ok(moved > 1, `Auto muss sich bewegen (bewegt: ${moved})`);
});

test("Neonhain Vector: Kollision drückt das Auto aus einem Gebäude heraus", () => {
  const { updateCar, state, colliders } = runGameSandbox();
  state.phase = "running";
  const box = colliders[0];
  assert.ok(box, "die Stadt muss Kollisions-Boxen haben");
  // Auto 3 Einheiten vor die Gebäudekante setzen und mit Tempo hineinfahren
  const centerX = (box.x0 + box.x1) / 2;
  state.x = centerX;
  state.z = box.z1 + 3;
  state.heading = Math.PI; // Front zeigt in -z-Richtung auf das Gebäude
  state.vx = 0;
  state.vz = -40; // volle Fahrt Richtung Gebäude
  for (let step = 0; step < 20; step += 1) {
    updateCar(0.05);
  }
  const closestX = Math.max(box.x0, Math.min(state.x, box.x1));
  const closestZ = Math.max(box.z0, Math.min(state.z, box.z1));
  const distance = Math.hypot(state.x - closestX, state.z - closestZ);
  // OBB-Halblänge 2.1 (NEONBAY-SAT statt Kreis-Radius 2.3)
  assert.ok(distance >= 2.0, `Auto muss aus dem Gebäude gedrückt sein (Abstand: ${distance})`);
  assert.ok(state.damage > 0, "Kollision muss Schaden verursachen");
});

test("Neonhain Vector: Checkpoint-Erreichen gibt Punkte und neuen Marker", () => {
  const { updateCar, state } = runGameSandbox();
  state.phase = "running";
  const markerBefore = { ...state.marker };
  state.x = state.marker.x;
  state.z = state.marker.z + 4;
  state.heading = Math.PI; // Front zeigt in -z-Richtung auf den Marker
  state.vx = 0;
  state.vz = -6;
  updateCar(0.1);
  assert.ok(state.score > 0, "Checkpoint muss Punkte geben");
  assert.equal(state.checkpoints, 1, "Checkpoint-Zähler muss steigen");
  const reached = Math.hypot(state.x - state.marker.x, state.z - state.marker.z) < 5.2;
  assert.ok(!reached, "der Marker muss an eine neue Position wandern");
  assert.ok(
    state.marker.x !== markerBefore.x || state.marker.z !== markerBefore.z,
    "Marker-Koordinaten müssen sich ändern",
  );
});

test("Neonhain Vector: Handbremse erzeugt Drift, normales Grip zieht zur Fahrtrichtung", () => {
  const normal = runGameSandbox();
  const drift = runGameSandbox();
  for (const g of [normal, drift]) {
    g.state.phase = "running";
    g.state.x = 0; // Straßenmitte (roadCenters[3] = 0)
    g.state.z = 0;
    g.state.heading = 0; // Front zeigt +z
    g.state.vx = 0;
    g.state.vz = 20;
    g.state.input.left = true;
  }
  drift.state.input.handbrake = true;
  for (let step = 0; step < 20; step += 1) {
    normal.updateCar(0.05);
    drift.updateCar(0.05);
  }
  const slipAngle = (g: ReturnType<typeof runGameSandbox>) => {
    const v = Math.hypot(g.state.vx, g.state.vz);
    if (v < 0.01) return 0;
    const fx = Math.sin(g.state.heading);
    const fz = Math.cos(g.state.heading);
    const cross = Math.abs((g.state.vx * fz - g.state.vz * fx) / v);
    return Math.asin(Math.max(-1, Math.min(1, cross)));
  };
  assert.ok(
    slipAngle(drift) > slipAngle(normal),
    `Handbremse muss mehr Drift erlassen (drift: ${slipAngle(drift)}, normal: ${slipAngle(normal)})`,
  );
});

test("Neonhain Vector: Gewichtstransfer-Optik neigt das Auto in Kurven", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.state.x = 0;
  g.state.z = 0;
  g.state.heading = 0;
  g.state.vx = 8; // Querfahrtempo relativ zur Front (+z) erzeugt Seitenneigung
  g.state.vz = 0;
  for (let step = 0; step < 20; step += 1) {
    g.updateCar(0.05);
  }
  assert.notEqual(g.state.roll, 0, "Seitenneigung sollte sich einstellen");
  assert.ok(Math.abs(g.state.roll) <= 0.09, "Seitenneigung bleibt begrenzt");
});

test("Neonhain Vector: Reset setzt auf die nächste Straßenmitte und stoppt", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.state.x = 5;
  g.state.z = 7;
  g.state.vx = 10;
  g.state.vz = 5;
  g.resetCarOnRoad();
  const onRoad = g.roadCenters.includes(g.state.x) || g.roadCenters.includes(g.state.z);
  assert.ok(onRoad, "Auto muss auf einer Straßenachse landen");
  assert.equal(g.state.vx, 0);
  assert.equal(g.state.vz, 0);
  assert.equal(g.state.speed, 0);
});

test("Neonhain Vector: Verkehr fährt, bremst vor dem Spieler und Kollisionen schaden", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  assert.ok(g.trafficCars.length >= 4, "es muss Verkehr in der Stadt geben");
  const npc = g.trafficCars[0];
  // Spieler weit weg: NPC fährt an und kommt voran
  g.state.x = 500;
  g.state.z = 500;
  npc.stopTimer = 0;
  npc.speed = 0;
  const xBefore = npc.x;
  const zBefore = npc.z;
  for (let step = 0; step < 60; step += 1) {
    g.updateTraffic(0.016);
  }
  assert.ok(npc.speed > 0, "NPC muss anfahren");
  assert.ok(Math.hypot(npc.x - xBefore, npc.z - zBefore) > 1, "NPC muss sich fortbewegen");
  // Spieler direkt auf der Vorschau-Position: NPC bremst
  npc.speed = npc.target;
  g.state.x = npc.x + Math.sin(npc.heading) * 6;
  g.state.z = npc.z + Math.cos(npc.heading) * 6;
  g.updateTraffic(0.1);
  assert.ok(npc.speed < npc.target, "NPC muss vor dem Spieler bremsen");
  // Anrempeln: Schaden für den Spieler, NPC stoppt kurz
  // (SAT-Boxen: Halbbreiten 1.0 + 0.95, daher Überlappung ab ~1.95)
  g.state.x = npc.x + 1.2;
  g.state.z = npc.z;
  g.state.vx = -30;
  g.state.vz = 0;
  const damageBefore = g.state.damage;
  g.updateTraffic(0.016);
  assert.ok(g.state.damage > damageBefore, "Zusammenstoß muss Schaden verursachen");
  assert.ok(npc.stopTimer > 0, "gerammter NPC hält kurz an");
});

test("Neonhain Vector: Wegpunkt-Navigation — NPC biegt an der Stadtgrenze deterministisch ab", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.state.x = 500;
  g.state.z = 500;
  const npc = g.trafficCars[0];
  // NPC fährt +x auf die Eck-Kreuzung (roadCenters.at(-1)!, roadCenters.at(-1)!) zu:
  // geradeaus verlässt die Stadt, rechts raus — nur links (−x) bleibt übrig.
  const nodeX = g.roadCenters.at(-1)!;
  const nodeZ = g.roadCenters.at(-1)!;
  npc.x = nodeX - 6;
  npc.z = nodeZ - 3.5;
  npc.heading = Math.PI / 2;
  npc.waypointHeading = Math.PI / 2;
  npc.waypoint = {
    x: nodeX + Math.cos(Math.PI / 2) * 3.5,
    z: nodeZ - Math.sin(Math.PI / 2) * 3.5,
  };
  npc.speed = npc.target;
  npc.stopTimer = 0;
  const bound = g.roadCenters.at(-1)! + 10;
  for (let step = 0; step < 400; step += 1) {
    g.updateTraffic(0.016);
    assert.ok(Math.abs(npc.x) <= bound && Math.abs(npc.z) <= bound, "NPC bleibt im Stadtgebiet");
  }
  assert.ok(
    Math.cos(npc.heading) < -0.9,
    "NPC muss an der Grenze abbiegen und nun in -z-Richtung fahren",
  );
  assert.ok(npc.z < nodeZ, "NPC ist auf der neuen Straße angekommen");
});

test("Neonhain Vector: Kollisionen erzeugen Funken, Handbremsen Drift-Rauch, Pool ist begrenzt", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.state.x = 0;
  g.state.z = 0;
  g.state.heading = 0;
  g.state.vx = 0;
  g.state.vz = 30;
  g.state.input.handbrake = true;
  for (let step = 0; step < 6; step += 1) {
    g.updateCar(0.05);
  }
  assert.ok(
    g.particles.some((p) => p.kind === "smoke"),
    "Handbremsen-Rauch sollte entstehen",
  );
  // Funken: mit Tempo in das erste Gebäude fahren
  const box = g.colliders[0];
  g.state.input.handbrake = false;
  g.state.x = (box.x0 + box.x1) / 2;
  g.state.z = box.z1 + 3;
  g.state.heading = Math.PI;
  g.state.vx = 0;
  g.state.vz = -40;
  for (let step = 0; step < 20; step += 1) {
    g.updateCar(0.05);
  }
  assert.ok(
    g.particles.some((p) => p.kind === "spark"),
    "Kollisions-Funken sollten entstehen",
  );
  // Pool-Obergrenze: Partikel verschwinden wieder
  for (let step = 0; step < 120; step += 1) {
    g.updateParticles(0.1);
  }
  assert.ok(g.particles.length < 120, "Partikel-Pool darf nicht unbegrenzt wachsen");
  assert.ok(g.particles.length >= 0);
});

test("Neonhain Vector: A*-Routenplanung liefert kürzeste Fahrtrichtungen", () => {
  const { routeHeadings, roadCenters } = runGameSandbox();
  assert.ok(routeHeadings, "routeHeadings muss exportiert sein");
  // Ecke zu Ecke: 6 Schritte +x und 6 Schritte +z = 12 Heading-Schritte
  const route = routeHeadings(0, 0, 6, 6);
  assert.ok(
    route && route.length === 12,
    `Route Ecke-zu-Ecke muss 12 Schritte haben (hat ${route?.length})`,
  );
  const allowed = new Set([0, Math.PI / 2, Math.PI, -Math.PI / 2]);
  // Route auf dem Raster nachfahren: Ende muss am Zielknoten ankommen
  let i = 0;
  let j = 0;
  for (const h of route ?? []) {
    assert.ok(allowed.has(h), "nur Kreuzungs-Headings sind erlaubt");
    i += Math.round(Math.sin(h));
    j += Math.round(Math.cos(h));
  }
  assert.equal(i, 6);
  assert.equal(j, 6);
  // Grenzknoten: Route von der Südgrenze nach Norden darf nicht aus der Stadt führen
  const border = routeHeadings(6, 0, 0, 3);
  assert.ok(border && border.length === 9, "Border-Route muss 9 Schritte haben");
  // Start = Ziel: leere Route
  const same = routeHeadings(2, 2, 2, 2);
  assert.ok(same && same.length === 0, "Start = Ziel muss eine leere Route liefern");
  assert.equal(roadCenters.length, 9, "9×9-Straßenraster bleibt Basis der Planung");
});

test("Neonhain Vector: NPC-Gegenseitig-Vermeidung — Verkehr bremst vor anderem Fahrzeug", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.state.x = 500;
  g.state.z = 500;
  const rear = g.trafficCars[0];
  const front = g.trafficCars[1];
  // Beide auf derselben Spur (heading 0 = +z), Wartender 5 Einheiten voraus
  const laneX = g.roadCenters[2] - 3.5; // Rechtsverkehr-Spur von heading 0
  const zBase = g.roadCenters[2];
  rear.x = laneX;
  rear.z = zBase;
  rear.heading = 0;
  rear.waypoint = { x: laneX, z: zBase + 40 };
  rear.waypointHeading = 0;
  rear.route = [0, 0, 0];
  rear.routeIndex = 0;
  rear.speed = 12;
  rear.target = 12;
  rear.stopTimer = 0;
  front.x = laneX;
  front.z = zBase + 5;
  front.heading = 0;
  front.speed = 0;
  front.stopTimer = 2;
  const speedBefore = rear.speed;
  for (let step = 0; step < 45; step += 1) {
    g.updateTraffic(0.016);
  }
  assert.ok(
    rear.speed < speedBefore,
    `NPC muss vor vorausfahrendem NPC bremsen (${rear.speed} < ${speedBefore})`,
  );
  assert.ok(rear.speed === 0, "NPC muss hinter dem anderen zum Stehen kommen");
  assert.ok(rear.z < front.z, "NPC darf den Vordermann nicht durchfahren");
});

test("Neonhain Vector: 8 NPC-Fahrzeuge mit Routen-Feldern im Verkehr", () => {
  const g = runGameSandbox();
  assert.equal(g.trafficCars.length, 8, "Verkehrsdichte ist auf 8 NPCs erhöht");
  for (const npc of g.trafficCars) {
    assert.ok(npc.route === null || Array.isArray(npc.route), "route-Feld muss existieren");
    assert.equal(typeof npc.routeIndex, "number", "routeIndex muss existieren");
    assert.ok(
      Number.isFinite(npc.x) && Number.isFinite(npc.z),
      "NPC-Positionen müssen endlich sein",
    );
  }
});

test("Neonhain Vector: NEONBAY-Reifenmodell — Magic-Formula-Kurve ist echt portiert", () => {
  const { NB_MFy } = runGameSandbox();
  assert.equal(NB_MFy(0), 0, "kein Slipwinkel heißt keine Querkraft");
  assert.ok(Math.abs(NB_MFy(0.141)) > 0.9, "Peak der Kurve nahe der NEONBAY-Konstante 0.141");
  assert.ok(
    Math.abs(NB_MFy(2)) < Math.abs(NB_MFy(0.5)),
    "nach dem Peak fällt die Kurve ab (Gripverlust bei großem Slip)",
  );
  assert.ok(Math.abs(NB_MFy(-0.141) + NB_MFy(0.141)) < 1e-9, "Kurve ist symmetrisch");
});

test("Neonhain Vector: NEONBAY-SAT — getrennte Boxen überlappen nicht, überlappende werden erkannt", () => {
  const { nbSat } = runGameSandbox();
  const box = (x: number, z: number, h: number) => ({
    x,
    z,
    h,
    hl: 2.1,
    hw: 1.0,
  });
  // Weit auseinander: keine Kollision
  assert.equal(nbSat(box(0, 0, 0), box(0, 50, 0)), null, "getrennte Boxen ergeben null");
  // Kopf-Versatz entlang der Fahrtrichtung: Überlappung wird erkannt
  const front = nbSat(box(0, 0, 0), box(0, 3, 0));
  assert.ok(front && front.d > 0, "überlappende Boxen liefern Tiefe > 0");
  assert.ok(
    Math.abs(front.n[0]) < 0.01 && Math.abs(Math.abs(front.n[1]) - 1) < 0.01,
    "Normal zeigt entlang der Trennachse (z)",
  );
  // 90°-gedrehte Boxen: SAT prüft alle vier Achsen
  const cross = nbSat(box(0, 0, 0), box(1.5, 0, Math.PI / 2));
  assert.ok(cross && cross.d > 0, "gekreuzte Boxen kollidieren");
  assert.equal(
    nbSat(box(0, 0, 0), box(0, 4, Math.PI / 2)),
    null,
    "seitlich getrennt bleibt getrennt",
  );
});

test("Neonhain Vector: NPC-Fahrzeuge durchfahren sich nicht mehr gegenseitig", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.state.x = 500;
  g.state.z = 500;
  const a = g.trafficCars[0];
  const b = g.trafficCars[1];
  // Zwei NPCs überlappend auf derselben Spur (heading 0 = +z)
  const laneX = g.roadCenters[2] - 3.5;
  a.x = laneX;
  a.z = g.roadCenters[2];
  a.heading = 0;
  a.speed = 8;
  a.stopTimer = 0;
  b.x = laneX;
  b.z = g.roadCenters[2] + 3; // Überlappung: Summe der Halblängen 4.1 > 3
  b.heading = 0;
  b.speed = 8;
  b.stopTimer = 0;
  for (let step = 0; step < 30; step += 1) {
    g.updateTraffic(0.016);
  }
  const gap = Math.abs(b.z - a.z);
  assert.ok(gap >= 4.0, `NPCs müssen auseinandergedrängt werden (Abstand: ${gap})`);
});

test("Neonhain Vector: Missionen zielen in wechselnde Bezirke auf echten Kreuzungen", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.state.x = 0;
  g.state.z = 0;
  const districtsSeen = new Set<string>();
  for (let mission = 0; mission < 8; mission += 1) {
    const before = g.districtName(g.state.marker.x, g.state.marker.z);
    g.placeMarker();
    const after = g.districtName(g.state.marker.x, g.state.marker.z);
    // Marker liegt auf einer echten Kreuzung
    assert.ok(
      g.roadCenters.includes(g.state.marker.x) && g.roadCenters.includes(g.state.marker.z),
      "Missionsziel muss auf einer Straßenkreuzung liegen",
    );
    // Bezirk wechselt (sofern das Ziel weit genug weg ist — nach 8 Missionen muss Bewegung drin sein)
    districtsSeen.add(after);
    if (before !== after) districtsSeen.add(before);
  }
  assert.ok(
    districtsSeen.size >= 2,
    `Missionen müssen die Bezirke wechseln (gesehen: ${[...districtsSeen].join(", ")})`,
  );
});

test("Neonhain Vector: A*-Route führt auf der Minimap vom Spieler zum Missionsziel", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.state.x = g.roadCenters[0];
  g.state.z = g.roadCenters[0];
  g.state.marker = { x: g.roadCenters[6], z: g.roadCenters[6] };
  g.updateMissionRoute(5);
  const route = g.missionRoute;
  assert.ok(
    route && route.length >= 12,
    `Route muss mindestens 12 Knoten haben (hat ${route?.length})`,
  );
  const first = route?.[0];
  const last = route?.[route.length - 1];
  assert.ok(
    first && first.x === g.roadCenters[0] && first.z === g.roadCenters[0],
    "Route startet am Spielers-Knoten",
  );
  assert.ok(
    last && last.x === g.roadCenters[6] && last.z === g.roadCenters[6],
    "Route endet am Missionsziel",
  );
  // Route bleibt im Straßennetz: alle Punkte sind Kreuzungen
  for (const p of route ?? []) {
    assert.ok(
      g.roadCenters.includes(p.x) && g.roadCenters.includes(p.z),
      "Routenpunkte liegen auf Kreuzungen",
    );
  }
  // Planung wird nur alle 2 Sekunden neu gerechnet (Clock verhindert Flackern)
  g.updateMissionRoute(0.016);
  assert.equal(g.missionRoute, route, "innerhalb der 2s bleibt die Route stabil");
});

test("Neonhain Vector: Zeitbonus und Serie erhöhen die Missionsbelohnung ehrlich", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.state.streak = 0;
  g.state.score = 0;
  // Mission 1: direkt am Marker → volle Zeitbonus-Stufe (missionClock ≈ 0)
  g.state.x = g.state.marker.x;
  g.state.z = g.state.marker.z;
  g.updateCar(0.016);
  assert.equal(g.state.checkpoints, 1, "Checkpoint muss gezählt werden");
  assert.equal(g.state.score, 150, "schnelle Mission: 100 Basis + 50 Zeitbonus");
  assert.equal(g.state.streak, 1);
  // Mission 2: langsame Fahrt → nur Basiswert, Serie noch nicht belohnt
  g.state.x = g.state.marker.x;
  g.state.z = g.state.marker.z;
  g.state.missionClock = 40;
  g.updateCar(0.016);
  assert.equal(g.state.score, 250, "langsame Mission: +100 ohne Zeitbonus");
  // Mission 3: Serie ab 3 gibt zusätzlichen Serienbonus
  g.state.x = g.state.marker.x;
  g.state.z = g.state.marker.z;
  g.state.missionClock = 40;
  g.updateCar(0.016);
  assert.equal(g.state.score, 375, "dritte Mission: +100 + 25 Serienbonus");
  assert.equal(g.state.streak, 3);
});

test("Neonhain Vector: Reparatur-Pickups heilen 25 Schaden und wechseln den Ort", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.placeRepairKits();
  assert.ok(g.repairKits.length === 3, "es muss 3 Reparaturpakete geben");
  for (const kit of g.repairKits) {
    assert.ok(
      g.roadCenters.includes(kit.x) && g.roadCenters.includes(kit.z),
      "Pakete liegen auf Kreuzungen",
    );
  }
  g.state.damage = 40;
  g.state.x = g.repairKits[0].x;
  g.state.z = g.repairKits[0].z;
  const oldKit = { x: g.repairKits[0].x, z: g.repairKits[0].z };
  g.updateCar(0.016);
  assert.equal(g.state.damage, 15, "Überfahren muss genau 25 Schaden heilen");
  const moved = g.repairKits[0].x !== oldKit.x || g.repairKits[0].z !== oldKit.z;
  assert.ok(moved, "eingesammeltes Paket muss woanders neu erscheinen");
  assert.ok(
    g.roadCenters.includes(g.repairKits[0].x) && g.roadCenters.includes(g.repairKits[0].z),
    "neues Paket liegt wieder auf einer Kreuzung",
  );
  // Kein Heil-Overkill: Schaden geht nie über 0 hinaus
  g.state.damage = 10;
  g.state.x = g.repairKits[1].x;
  g.state.z = g.repairKits[1].z;
  g.updateCar(0.016);
  assert.equal(g.state.damage, 0, "Heilung darf nicht unter 0 fallen");
});

test("Neonhain Vector: Garage wählt Fahrzeuge mit echt unterschiedlichen Fahrwerten", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  for (const id of ["kaito", "comet", "transit", "chiron", "porsche911", "lindenSedan"]) {
    assert.ok(Object.keys(g.CARS).includes(id), id + " muss verfügbar bleiben");
    assert.ok(html.includes('value="' + id + '"'));
  }
  g.applyCar();
  const base = g.carAccel;
  assert.equal(g.state.carId, "kaito", "Standard ist der Kaito EV");
  // Ohne echte Auswahl (Stub-Select hat leeren Wert) bleibt das Standard-Auto
  g.applyCar();
  assert.equal(g.carAccel, base, "ohne echte Auswahl bleibt das Auto unverändert");
  const specs = Object.values(g.CARS);
  const accels = new Set(specs.map((c) => c.accel));
  const grips = new Set(specs.map((c) => c.grip));
  assert.ok(
    accels.size === specs.length && grips.size === specs.length,
    "Fahrwerte müssen sich wirklich unterscheiden",
  );
  assert.ok(
    Math.max(...accels) > 40 && Math.min(...accels) < 30,
    "schnellster > 40, trägster < 30",
  );
});

test("Neonhain Vector: Zeitlimit-Missionen kündigen sich an und verfallen ehrlich", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  assert.equal(g.state.missionLimit, null, "Mission 1 hat kein Zeitlimit");
  g.placeMarker();
  assert.equal(g.state.missionLimit, null, "Mission 2 hat kein Zeitlimit");
  g.placeMarker();
  assert.equal(g.state.missionLimit, 45, "Mission 3 hat ein 45-s-Zeitlimit");
  // Ablauf: Serie geht verloren, neue Mission startet, keine Punkte.
  g.state.streak = 4;
  g.state.score = 500;
  g.state.missionClock = 46;
  const beforeMarker = { x: g.state.marker.x, z: g.state.marker.z };
  g.updateCar(0.016);
  assert.equal(g.state.streak, 0, "verpasste Zeitlimit-Mission bricht die Serie");
  assert.equal(g.state.score, 500, "verpasste Mission gibt keine Punkte");
  assert.ok(g.state.missionClock < 45, "neue Mission startet mit neuer Uhr");
  assert.equal(
    g.state.missionLimit,
    null,
    "nach einem Fehlschlag folgt wieder eine normale Mission",
  );
  assert.ok(
    g.state.marker.x !== beforeMarker.x || g.state.marker.z !== beforeMarker.z,
    "nach Ablauf muss ein neues Missionsziel stehen",
  );
});

test("Neonhain Vector: Tag/Nacht-Zyklus leitet Himmel und Helligkeit ehrlich ab", () => {
  const g = runGameSandbox();
  const day = g.skyColorFor(0.5);
  const night = g.skyColorFor(0.0);
  const dusk = g.skyColorFor(0.8);
  assert.notEqual(day, night, "Tag und Nacht müssen verschiedene Himmelfarben haben");
  assert.notEqual(dusk, day, "Abendrot muss sich vom Tag unterscheiden");
  assert.ok(g.daynessFor(0.5) > 0.9, "Tagsüber volle Helligkeit");
  assert.ok(g.daynessFor(0.0) < 0.2, "Nachts deutliche Dunkelheit");
  // Zyklus: Farbe wiederholt sich nach einer vollen Periode
  assert.equal(g.skyColorFor(1.0), g.skyColorFor(0.0), "Der Zyklus muss geschlossen sein");
  // 90 s sind ein Achtel des normalen 12-Minuten-Spieltags.
  g.state.phase = "running";
  g.state.timeOfDay = 0.0;
  for (let i = 0; i < 20; i += 1) g.updateCar(4.5);
  assert.ok(
    Math.abs(g.state.timeOfDay - 0.125) < 0.00001,
    `90 s Fahrt müssen ein Achtel des normalen Zyklus ergeben (ist: ${g.state.timeOfDay})`,
  );
});

test("Neonhain Vector: Regen macht die Straße ehrlich rutschiger und kündigt sich an", () => {
  const g = runGameSandbox();
  assert.equal(g.rainGripFactor("clear"), 1, "trockene Straße: voller Grip");
  assert.ok(g.rainGripFactor("rain") < 1, "Regen: messbar weniger Grip");
  // Wetter wechselt deterministisch nach 75 s Fahrt
  g.state.phase = "running";
  g.state.weatherClock = 0;
  const startWeather = g.state.weather;
  for (let i = 0; i < 20; i += 1) g.updateCar(4.0); // 80 s
  assert.notEqual(g.state.weather, startWeather, "nach 75 s muss das Wetter wechseln");
  assert.ok(g.state.weatherClock < 75, "Uhr beginnt danach erneut bei 0");
  // Regen erzeugt sichtbare Tropfen im Partikelpool
  g.state.weather = "rain";
  for (let i = 0; i < 10; i += 1) g.updateCar(0.016);
  assert.ok(
    g.particles.some((p) => p.kind === "rain"),
    "Regen muss Tropfen erzeugen",
  );
});

test("Neonhain Vector: Fußgänger bewegen sich auf dem Gehweg und halten Abstand", () => {
  const g = runGameSandbox();
  g.initPedestrians();
  assert.ok(g.pedestrians.length === 30, "12 in der Weststadt und 18 auf der Skyline-Insel");
  g.state.phase = "running";
  g.state.x = -9999; // weit weg: alle laufen frei
  const before = g.pedestrians.map((p) => {
    const pos = g.pedestrianPos(p);
    return { x: pos.x, z: pos.z };
  });
  for (let i = 0; i < 20; i += 1) g.updatePedestrians(0.5);
  const moved = g.pedestrians.filter((p, idx) => {
    const pos = g.pedestrianPos(p);
    return Math.hypot(pos.x - before[idx].x, pos.z - before[idx].z) > 0.1;
  });
  assert.ok(moved.length >= 10, "mindestens 10 Fußgänger müssen sich bewegen");
  // Nahes Auto: Figuren in der Nähe bleiben respektvoll stehen
  g.state.x = g.pedestrianPos(g.pedestrians[0]).x;
  g.state.z = g.pedestrianPos(g.pedestrians[0]).z;
  for (let i = 0; i < 10; i += 1) g.updatePedestrians(0.5);
  const near = g.pedestrians[0];
  assert.equal(near.moving, false, "Fußgänger beim Auto muss stehen bleiben");
  const frozenPos = g.pedestrianPos(near);
  for (let i = 0; i < 5; i += 1) g.updatePedestrians(0.5);
  const after = g.pedestrianPos(near);
  assert.ok(
    Math.hypot(after.x - frozenPos.x, after.z - frozenPos.z) < 0.001,
    "stehender Fußgänger darf sich nicht bewegen",
  );
  // Fußgänger bleiben im Stadtbereich und auf Gehwegen (nicht auf der Straße)
  for (const p of g.pedestrians) {
    const pos = g.pedestrianPos(p);
    const boundary = g.roadCenters.at(-1)! + 7;
    const west = Math.abs(pos.x) <= boundary && Math.abs(pos.z) <= boundary;
    const skyline = g.onSkyline(pos.x, pos.z, 1) && g.skylineGround(pos.x, pos.z) > 0.2;
    assert.ok(west || skyline, "Fußgänger bleiben in der Stadt");
  }
});

test("Neonhain Vector: Tacho zeigt ehrliches km/h und Missionszeit läuft mit", () => {
  const g = runGameSandbox();
  assert.equal(g.KMH_FACTOR, 3.6, "km/h-Umrechnung muss 3,6 sein (m/s → km/h)");
  g.state.phase = "running";
  g.state.vx = 0;
  g.state.vz = 0;
  g.state.input.gas = true;
  for (let i = 0; i < 30; i += 1) g.updateCar(0.1);
  const expectedKmh = Math.round(g.state.speed * 3.6);
  assert.ok(
    expectedKmh > 40 && expectedKmh <= Math.round(46 * 3.6),
    `Tacho-Wert muss zur Physik passen (ist: ${expectedKmh} km/h)`,
  );
  assert.ok(g.state.missionClock > 0, "Missionszeit muss mit der Fahrt laufen");
});

test("Neonhain Vector: Skidmarks entstehen beim Drift, verblassem und sind begrenzt", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  assert.equal(g.skidMarks.length, 0, "ohne Drift keine Spuren");
  // Handbremse + Tempo: Spuren müssen entstehen
  g.state.vx = 20;
  g.state.vz = 0;
  g.state.input.handbrake = true;
  for (let i = 0; i < 12; i += 1) g.updateCar(0.016);
  g.state.input.handbrake = false;
  assert.ok(g.skidMarks.length > 0, "Drift muss Reifenspuren hinterlassen");
  const count = g.skidMarks.length;
  // Begrenzung auf 40 Spuren (älteste zuerst weg)
  for (let i = 0; i < 60; i += 1) g.spawnSkidMark(i, 0, 0);
  assert.ok(g.skidMarks.length <= 40, "Spuren-Pool muss auf 40 begrenzt sein");
  // Verblassem: nach 4 s ist eine Spur weg, Alpha läuft gegen 0
  assert.ok(g.skidAlpha(4) > 0.5 && g.skidAlpha(4) <= 0.55, "frische Spur fast volle Deckkraft");
  assert.equal(g.skidAlpha(0), 0, "abgelaufene Spur unsichtbar");
  const marks = g.skidMarks.slice();
  for (let i = 0; i < 5; i += 1) g.updateSkidMarks(1);
  assert.ok(g.skidMarks.length < marks.length, "Spuren müssen mit der Zeit verschwinden");
  assert.equal(count > 0, true);
});

test("Neonhain Vector: Kamera-Shake entsteht bei harten Kollisionen und klingt ab", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.state.shake = 0;
  // Harter Aufprall: Shake steigt
  g.state.x = g.state.marker.x;
  g.state.z = g.state.marker.z;
  g.state.vx = 0;
  g.state.vz = 0;
  g.state.shake = 0.8;
  for (let i = 0; i < 20; i += 1) g.updateCar(0.1);
  assert.ok(g.state.shake < 0.4, `Shake muss abklingen (ist: ${g.state.shake})`);
  for (let i = 0; i < 50; i += 1) g.updateCar(0.1);
  assert.ok(g.state.shake < 0.01, "Shake muss gegen 0 gehen");
});

test("Neonhain Vector: vier Bezirks-Landmarken mit echten Kollidern", () => {
  const g = runGameSandbox();
  const kinds = Object.values(g.LANDMARK_BLOCKS);
  assert.deepEqual(
    kinds.slice().sort(),
    ["funkwerk", "hafenkante", "kupferviertel", "lindenring"].sort(),
    "jeder Bezirk muss eine Landmarke haben",
  );
  // Landmarken-Blöcke müssen in den vier verschiedenen Quadranten liegen
  const quadrant = (key: string) => {
    const [i, j] = key.split("-").map(Number);
    return (i < 3 ? "W" : "O") + (j < 3 ? "S" : "N");
  };
  const quads = new Set(Object.keys(g.LANDMARK_BLOCKS).map(quadrant));
  assert.equal(quads.size, 4, "Landmarken müssen über alle vier Quadranten verteilt sein");
});

test("Neonhain Vector: parkende Autos blockieren ehrlich und stehen am Rand", () => {
  const g = runGameSandbox();
  g.initParkedCars();
  assert.ok(g.parkedCars.length >= 8, `mindestens 8 parkende Autos (ist: ${g.parkedCars.length})`);
  for (const pc of g.parkedCars.filter((car) => car.x <= g.WORLD_HALF)) {
    // Nahe einer Straßenlinie (am Fahrbahnrand, nicht exakt auf der Mitte)
    const distToRoad = Math.min(
      ...g.roadCenters.map((c) => Math.min(Math.abs(pc.x - c), Math.abs(pc.z - c))),
    );
    assert.ok(
      distToRoad < 8,
      `parkende Autos müssen an einer Straße stehen (Abstand: ${distToRoad})`,
    );
    // Kopfstein-Pflaster-Check: kein Auto parkt AUF einer Kreuzungsmitte
    const distToCenter = Math.min(...g.roadCenters.map((c) => Math.hypot(pc.x - c, pc.z - c)));
    assert.ok(distToCenter > 1, "parkende Autos dürfen die Kreuzungsmitte nicht blockieren");
  }
  // Kollision: volle Fahrt gegen ein geparktes Auto muss abbremsen
  g.state.phase = "running";
  const target = g.parkedCars[0];
  g.state.x = target.x - Math.sin(target.heading) * 12;
  g.state.z = target.z - Math.cos(target.heading) * 12;
  g.state.heading = target.heading;
  g.state.vx = Math.sin(target.heading) * 30;
  g.state.vz = Math.cos(target.heading) * 30;
  const speedBefore = Math.hypot(g.state.vx, g.state.vz);
  for (let i = 0; i < 30; i += 1) g.updateCar(0.016);
  const speedAfter = g.state.speed;
  assert.ok(speedAfter < speedBefore, "parkende Autos müssen gebremst werden");
});

test("Neonhain Vector: Erfolge schalten ehrlich frei und nur einmal", () => {
  const g = runGameSandbox();
  assert.ok(g.ACHIEVEMENTS.length === 5, "es muss 5 Erfolge geben");
  g.state.phase = "running";
  g.state.checkpoints = 0;
  g.state.score = 0;
  g.state.streak = 0;
  g.state.distance = 0;
  g.state.cleanStreak = 0;
  g.checkAchievements();
  assert.equal(g.unlockedAchievements.length, 0, "ohne Leistung kein Erfolg");
  g.state.checkpoints = 1;
  g.checkAchievements();
  assert.ok(g.unlockedAchievements.includes("first"), "\u201eErste Fahrt\u201c muss frei sein");
  const afterFirst = g.unlockedAchievements.length;
  g.checkAchievements();
  assert.equal(
    g.unlockedAchievements.length,
    afterFirst,
    "Erfolge dürfen nicht doppelt freigeschaltet werden",
  );
  g.state.distance = 1000;
  g.checkAchievements();
  assert.ok(g.unlockedAchievements.includes("distance"), "Distanz-Erfolg muss frei sein");
  assert.equal(g.unlockedAchievements.length, afterFirst + 1);
});

test("Neonhain Vector: Statistiken zählen ehrlich Distanz, Tempo, Kollisionen und Zeit", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.state.stats.playTime = 0;
  g.state.stats.topSpeed = 0;
  g.state.stats.crashes = 0;
  g.state.distance = 0;
  g.state.input.gas = true;
  for (let i = 0; i < 30; i += 1) g.updateCar(0.1);
  assert.ok(g.state.distance > 0, "Distanz muss mit der Fahrt wachsen");
  assert.ok(g.state.stats.topSpeed > 0, "Top-Tempo muss aufgezeichnet werden");
  assert.ok(Math.abs(g.state.stats.playTime - 3) < 0.01, "3 s Fahrt = 3 s Spielzeit");
  const dist1 = g.state.distance;
  for (let i = 0; i < 10; i += 1) g.updateCar(0.1);
  assert.ok(g.state.distance > dist1, "Distanz integriert weiter");
});

test("Neonhain Vector: Verkehrsdichte ist w\u00e4hlbar und Lenken wird sanft gegl\u00e4ttet", () => {
  const g = runGameSandbox();
  // Standard bleibt 8 NPC-Fahrzeuge
  assert.equal(g.trafficCars.length, 8, "Standard-Verkehrsdichte ist 8");
  assert.equal(g.trafficTargetCount(), 8, "ohne Auswahl gilt der Standard");
  // Neu aufbauen erh\u00e4lt die NPC-Struktur (route-Felder bleiben gepinnt)
  g.initTraffic();
  assert.equal(g.trafficCars.length, 8);
  for (const t of g.trafficCars) {
    assert.ok("route" in t && "waypoint" in t, "NPCs behalten ihre Navigationsfelder");
  }
  // Sanftes Lenken: Einzelframes bauen den Lenkwinkel erst auf
  g.state.phase = "running";
  g.state.steerSmooth = 0;
  g.state.speed = 20;
  g.state.vx = 20;
  g.state.vz = 0;
  g.state.input.left = true;
  g.updateCar(0.016);
  const smoothEarly = Math.abs(g.state.steerSmooth);
  for (let i = 0; i < 30; i += 1) g.updateCar(0.016);
  assert.ok(smoothEarly < 0.2, "erster Frame darf noch nicht voll lenken");
  assert.ok(Math.abs(g.state.steerSmooth) > 0.9, "nach 0,5 s ist der Lenk-Eingriff voll da");
  g.state.input.left = false;
  g.updateCar(0.016);
  assert.ok(Math.abs(g.state.steerSmooth) < 1, "Loslassen baut den Lenk-Eingriff ab");
});

test("Neonhain Vector: Auto-Qualität erkennt Geräte ehrlich und Regen folgt der Qualität", () => {
  const g = runGameSandbox();
  // Typisches Handy: hohe Pixeldichte, wenige Kerne → Niedrig
  assert.equal(g.pickAutoScale(3, 4), 0.6, "Handy-Profil muss Niedrig wählen");
  // Desktop mit vielen Kernen und niedriger Pixeldichte → Hoch
  assert.equal(g.pickAutoScale(1, 12), 1.25, "Desktop-Profil muss Hoch wählen");
  // Alles dazwischen → Mittel
  assert.equal(g.pickAutoScale(1.5, 8), 0.85, "Mittelfeld muss Mittel wählen");
  // Fehlende Kern-Zahl bleibt ehrlich beim konservativen Standard
  assert.equal(g.pickAutoScale(2, NaN), 0.6, "ohne Kern-Zahl konservativ");
  // Regen-Spawn folgt der Qualität
  assert.ok(
    g.rainSpawnCount() >= 2 && g.rainSpawnCount() <= 7,
    "feine Regenstreifen bleiben begrenzt",
  );
});

test("Neonhain Vector: Ausbau-Stand und ehrliche Grenzen sind im Spiel sichtbar", () => {
  const g = runGameSandbox();
  assert.ok(typeof g.pickAutoScale === "function");
  // Der HTML-Marker-Test oben pinnt Version-Banner und Grenzen-Text;
  // hier pinnt die Sandbox, dass das Spiel trotzdem sauber startet.
  g.state.phase = "running";
  g.state.input.gas = true;
  g.updateCar(0.5);
  assert.ok(g.state.speed > 0, "das Spiel muss nach Runde 26 fahrbar bleiben");
});

test("Neonhain: rounded garage models have distinct silhouettes and a smaller traffic mesh", () => {
  const { buildCar, buildTrafficCar, VERTEX_FLOATS: stride } = runGameSandbox();
  const color = "#58d8cb";
  const heights = new Map<string, number>();
  for (const id of ["kaito", "comet", "transit"]) {
    const mesh = buildCar(color, id);
    assert.equal(mesh.length % (3 * stride), 0);
    assert.ok(mesh.every(Number.isFinite));
    const x = mesh.filter((_, i) => i % stride === 0);
    const y = mesh.filter((_, i) => i % stride === 1);
    const z = mesh.filter((_, i) => i % stride === 2);
    assert.ok(new Set(x.map((n) => n.toFixed(2))).size > 35);
    assert.ok(Math.max(...x) <= 1.08 && Math.min(...x) >= -1.08);
    assert.ok(Math.max(...z) <= 2.17 && Math.min(...z) >= -2.17);
    heights.set(id, Math.max(...y));
  }
  assert.ok(heights.get("comet")! < heights.get("kaito")!);
  assert.ok(heights.get("kaito")! < heights.get("transit")!);
  assert.ok(buildTrafficCar(color).length < buildCar(color, "kaito").length * 0.75);
});

test("Neonhain: sky color is an RGB interpolation, not almost black in daytime", () => {
  const { skyColorFor } = runGameSandbox();
  assert.equal(skyColorFor(0), "#0a1220");
  assert.equal(skyColorFor(0.35), "#a9c4e0");
  assert.equal(skyColorFor(0.275), "#94accc");
});

test("Neonhain: front wheels steer and the rolling axle follows both directions", () => {
  const { rollWheel, wheelLocalMatrix, buildCar, VERTEX_FLOATS } = runGameSandbox();
  assert.ok(Math.abs(rollWheel(0, 3.35, 0.1) - 1) < 1e-10);
  assert.ok(Math.abs(rollWheel(1, -3.35, 0.1)) < 1e-10);
  assert.ok(Math.abs(rollWheel(1, 0, 0.1) - 1) < 1e-10);
  const front = wheelLocalMatrix(1, 1.31, 1, 0.7);
  const rear = wheelLocalMatrix(1, -1.31, 1, 0.7);
  assert.ok(Math.abs(front[2]) > 0.2);
  assert.equal(rear[2], 0);
  assert.deepEqual(Array.from(front.slice(12, 15)), [0.91, 0.34, 1.31]);
  const bodyOnly = buildCar("#58d8cb", "kaito", false);
  assert.ok(bodyOnly.some((n, i) => i % VERTEX_FLOATS === 9 && n === 4));
  assert.ok(bodyOnly.length < buildCar("#58d8cb", "kaito").length);
});

test("restart clears session totals, weather and effects without rebuilding reusable traffic meshes", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.state.distance = 1001;
  g.state.stats = { topSpeed: 39, crashes: 5, playTime: 123 };
  g.state.weather = "rain";
  g.state.timeOfDay = 0.9;
  g.state.damage = 55;
  g.state.input.gas = true;
  g.checkAchievements();
  g.spawnSkidMark(0, 0, 0);
  g.resetRun();
  assert.equal(g.state.stats.topSpeed, 0);
  assert.equal(g.state.stats.crashes, 0);
  assert.equal(g.state.stats.playTime, 0);
  assert.equal(g.state.distance, 0);
  assert.equal(g.state.damage, 0);
  assert.equal(g.state.weather, "clear");
  assert.equal(g.state.timeOfDay, 0.25);
  assert.equal(g.state.input.gas, false);
  assert.equal(g.skidMarks.length, 0);
  assert.equal(g.unlockedAchievements.length, 0);
  assert.equal(g.particles.length, 0);
  const knownMeshes = Array.from(g.trafficMeshes.values());
  for (let i = 0; i < 10; i += 1) g.initTraffic();
  assert.deepEqual(Array.from(g.trafficMeshes.values()), knownMeshes);
});

test("traffic and parked cars stay inside the world, even after repeated re-seeding", () => {
  const g = runGameSandbox();
  for (let i = 0; i < 30; i += 1) {
    g.initTraffic();
    g.initParkedCars();
    for (const car of [...g.trafficCars, ...g.parkedCars.filter((p) => p.x <= g.WORLD_HALF)]) {
      const bound = g.roadCenters.at(-1)! + 4;
      assert.ok(Math.abs(car.x) <= bound && Math.abs(car.z) <= bound);
    }
    const regional = g.parkedCars.filter((p) => p.x > g.WORLD_HALF);
    assert.equal(regional.length, 30, "18 im Osten, 12 auf der Skyline-Insel");
    for (const car of regional)
      assert.ok(g.onSkyline(car.x, car.z, 2) || (car.x >= 510 && car.x < 1220));
    for (const car of regional) assert.ok(Math.abs(car.z) < 174);
    assert.equal(
      new Set(g.trafficCars.map((car) => [car.x, car.z].join(","))).size,
      g.trafficCars.length,
    );
  }
});

test("marker selection invalidates old routing and falls back to another district", () => {
  const g = runGameSandbox();
  g.updateMissionRoute(0);
  assert.ok(g.missionRoute);
  g.state.marker = { x: -150, z: -150 };
  g.placeMarker(() => 0);
  assert.equal(g.missionRoute, null);
  const { x, z } = g.state.marker;
  assert.notEqual(g.districtName(x, z), g.districtName(-150, -150));
  assert.ok(Math.hypot(x - g.state.x, z - g.state.z) > 60);
  g.updateMissionRoute(0.016);
  assert.ok(g.missionRoute);
});

test("large or hidden viewports have a bounded, valid WebGL buffer", () => {
  const g = runGameSandbox();
  assert.deepEqual(Array.from(g.renderSize(390, 650, 1.25)), [487, 812]);
  assert.deepEqual(Array.from(g.renderSize(0, 0, 2)), [1, 1]);
  const [w, h] = g.renderSize(7700, 4300, 2.5);
  assert.ok(w <= 2560 && h <= 2560);
  assert.ok(w * h <= 3200000);
  assert.ok(Math.abs(w / h - 7700 / 4300) < 0.01);
});

test("invalid quality values fall back safely and reduced motion removes camera shake", () => {
  const g = runGameSandbox();
  assert.equal(g.selectedRenderScale("-3", 1, 8), 0.85);
  assert.equal(g.selectedRenderScale("Infinity", 1, 8), 0.85);
  assert.equal(g.selectedRenderScale("1.25", 1, 8), 1.25);
  assert.equal(g.selectedRenderScale("auto", 2, 4), 0.6);
  assert.equal(g.cameraShakeStrength(0.65, true), 0);
  assert.equal(g.cameraShakeStrength(0.65, false), 0.65);
});

test("Neonhain: the museum does not hit a car before its visible wall", () => {
  const g = runGameSandbox();
  const center = (g.roadCenters.at(-2)! + g.roadCenters.at(-1)!) / 2;
  g.state.phase = "running";
  g.parkedCars.length = 0;
  Object.assign(g.state, {
    x: center,
    z: center + 10.1,
    heading: Math.PI,
    vx: 0,
    vz: -16,
  });
  g.updateCar(0.016);
  assert.equal(g.state.damage, 0, "the nose is still clear of the rendered z edge");
  assert.ok(g.state.z < center + 10.1 && g.state.vz < -10);
  g.state.z = center + 9.18;
  g.updateCar(0.016);
  assert.ok(g.state.damage > 0, "actually reaching the wall still causes damage");
});

test("Neonhain: the park pavilion is open under the roof between columns", () => {
  const g = runGameSandbox();
  const centerX = (g.roadCenters[0] + g.roadCenters[1]) / 2;
  const centerZ = (g.roadCenters.at(-2)! + g.roadCenters.at(-1)!) / 2;
  g.state.phase = "running";
  g.parkedCars.length = 0;
  Object.assign(g.state, {
    x: centerX,
    z: centerZ - 9.15,
    heading: 0,
    vx: 0,
    vz: 12,
  });
  for (let i = 0; i < 10; i += 1) g.updateCar(0.016);
  assert.equal(g.state.damage, 0);
  assert.ok(g.state.z > centerZ - 7.5, "a driver can pass between the two columns");
});

test("Neonhain: simultaneous pedals hold the car still, but brake alone can reverse", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.state.input.gas = true;
  g.state.input.brake = true;
  for (let i = 0; i < 10; i += 1) g.updateCar(0.016);
  assert.equal(g.state.speed, 0);
  g.state.input.gas = false;
  for (let i = 0; i < 10; i += 1) g.updateCar(0.016);
  assert.ok(g.state.vz < -0.5);
});

test("Neonhain: vehicle glass and lamps have separate materials without clipping the wheel arch", () => {
  const { buildCar, VERTEX_FLOATS } = runGameSandbox();
  for (const id of ["kaito", "comet", "transit"]) {
    const body = buildCar("#58d8cb", id, false);
    const materials = new Set(body.filter((_, n) => n % VERTEX_FLOATS === 9));
    for (const m of [3, 4, 5, 7]) assert.ok(materials.has(m), id + " material " + m);
  }
  assert.ok(html.includes("vMaterial > 3.5 && vMaterial < 4.5"));
  assert.match(html, /const camDist = 11\.6 \+ Math\.min/);
  const cameraSelection = /const walkCamera = ([^;]+);/.exec(html);
  assert.ok(cameraSelection, "the render loop selects the movement camera");
  const selectCamera = (vectorFlight: boolean, onFoot: boolean, armed = false) =>
    vm.runInNewContext(cameraSelection[1], {
      vectorFlight,
      state: { onFoot },
      vectorCamera: () => "vector",
      weaponOut: () => armed,
      armedCamera: () => "armed",
      footCamera: () => "walk",
      clearCamera: (view: string) => `clear:${view}`,
    });
  assert.equal(selectCamera(false, true), "clear:walk");
  assert.equal(selectCamera(false, true, true), "clear:armed");
  assert.equal(selectCamera(false, false), null);
  assert.equal(selectCamera(true, true), "vector");
});

test("Neonhain: touch steering has a neutral center and scales smoothly to full lock", () => {
  const { steeringFromTouch, steeringGain } = runGameSandbox();
  assert.equal(steeringFromTouch(60, 10, 100), 0);
  assert.equal(steeringFromTouch(10, 10, 100), 1);
  assert.equal(steeringFromTouch(110, 10, 100), -1);
  assert.ok(steeringFromTouch(47, 10, 100) > 0 && steeringFromTouch(47, 10, 100) < 0.6);
  assert.equal(steeringGain("balanced"), 1);
  assert.ok(steeringGain("precise") < 1 && steeringGain("direct") > 1);
});

test("Neonhain: braking from motion stops before starting reverse", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  Object.assign(g.state, { heading: 0, vx: 0, vz: 2 });
  g.state.input.brake = true;
  for (let i = 0; i < 9; i += 1) g.updateCar(0.016);
  assert.equal(g.state.vz, 0, "holding brake after coming to a stop does not instantly reverse");
  for (let i = 0; i < 12; i += 1) g.updateCar(0.016);
  assert.ok(g.state.vz < -0.5, "intentionally holding the brake still lets you reverse");
});

test("Neonhain: the centered touch field is the default and arrow buttons remain optional", () => {
  assert.match(html, /id="steer-pad" class="touch-pad" data-layout="track"/);
  assert.match(html, /id="steer-track"\s+role="slider"[\s\S]*?aria-valuenow="0"/);
  assert.match(html, /<option value="track" selected>Lenkfeld<\/option>/);
  assert.match(html, /<option value="buttons">Pfeiltasten<\/option>/);
  assert.match(html, /trackContacts\.clear\(\)/);
  assert.match(html, /\["pointerup", "pointercancel", "lostpointercapture"\]/);
});

test("Neonhain: exit safely, walk, fire an arcade effect and return to driving", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.trafficCars.length = 0;
  g.parkedCars.length = 0;
  g.state.speed = 6;
  g.toggleVehicle();
  assert.equal(g.state.onFoot, false);
  g.state.speed = 0;
  g.toggleVehicle();
  assert.equal(g.state.onFoot, true);
  assert.equal(g.parkedCars.length, 1);
  const position = g.state.z;
  g.state.input.gas = true;
  g.updateWalking(0.1);
  assert.ok(g.state.z > position);
  g.flashPulse();
  assert.equal(g.state.pulse.age, 0);
  for (let i = 0; i < 8; i += 1) g.updateWalking(0.05);
  assert.equal(g.state.pulse, null);
  g.state.x = g.parkedCars[0].x + 1.8;
  g.state.z = g.parkedCars[0].z;
  g.toggleVehicle();
  assert.equal(g.state.onFoot, false);
  assert.equal(g.parkedCars.length, 0);
});

test("Neonhain: stopped NPC vehicle becomes the driven car but moving traffic cannot be taken", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.state.onFoot = true;
  g.parkedCars.length = 0;
  g.trafficCars.length = 0;
  const npc = { x: g.state.x + 2.6, z: g.state.z + 0.6, heading: 0, speed: 8 };
  g.trafficCars.push(npc);
  g.toggleVehicle();
  assert.equal(g.state.onFoot, true);
  assert.equal(g.trafficCars.length, 1);
  npc.speed = 0;
  g.toggleVehicle();
  assert.equal(g.state.onFoot, false);
  assert.equal(g.trafficCars.length, 0);
  assert.equal(g.state.z, npc.z);
  assert.equal(g.dismountedNpcs.length, 1);
});

test("Neonhain: Chiron and 911 keep unique geometry, color and garage handling", () => {
  const { buildCar, CARS, VERTEX_FLOATS } = runGameSandbox();
  assert.match(html, /<option value="chiron">Bugatti Chiron/);
  assert.match(html, /<option value="porsche911">Porsche 911/);
  const a = buildCar(CARS.chiron.color, "chiron", false);
  const b = buildCar(CARS.porsche911.color, "porsche911", false);
  const roof = (mesh: number[]) =>
    mesh.reduce((top, y, i) => (i % VERTEX_FLOATS === 1 ? Math.max(top, y) : top), 0);
  assert.ok(roof(a) < roof(b));
  assert.ok(a.length > 2000 && b.length > 2000 && a.length !== b.length);
  assert.ok(a.every(Number.isFinite) && b.every(Number.isFinite));
  assert.ok(CARS.chiron.accel > CARS.porsche911.accel);
  assert.ok(CARS.porsche911.turn > CARS.chiron.turn);
});

test("Neonhain: sports mirror caps stay on their side and rear lights work on both sides", () => {
  const { buildCar, VERTEX_FLOATS: stride } = runGameSandbox();
  for (const id of ["chiron", "porsche911", "kaito", "comet"]) {
    const mesh = buildCar("#e8eaeb", id, false);
    const mirrors = new Set<number>();
    const brakes = new Set<number>();
    const reverse = new Set<number>();
    for (let i = 0; i < mesh.length; i += 3 * stride) {
      const xs = [mesh[i], mesh[i + stride], mesh[i + 2 * stride]];
      const material = mesh[i + 9];
      // The GT light bar spans the centerline. Require outboard brake faces on both sides.
      if (mesh[i + 2] < -2 && material === 8 && Math.abs(xs[0]) > 0.38)
        brakes.add(Math.sign(xs[0]));
      if (mesh[i + 2] < -2 && material === 9) reverse.add(Math.sign(xs[0]));
      if (
        material !== 3 ||
        Math.max(...xs.map(Math.abs)) < 0.96 ||
        mesh[i + 1] < 0.96 ||
        Math.abs(mesh[i + 2]) > 1
      )
        continue;
      mirrors.add(Math.sign(xs[0]));
      assert.ok(Math.max(...xs) - Math.min(...xs) < 0.31, id + " mirror spans the cabin");
    }
    for (const parts of [mirrors, brakes, reverse])
      assert.deepEqual([...parts].sort(), [-1, 1], id);
  }
});

test("Neonhain: expanded city keeps a fully navigable nine-by-nine junction grid", () => {
  const g = runGameSandbox();
  assert.equal(g.roadCenters.length, 9);
  assert.ok(g.roadCenters.at(-1)! - g.roadCenters[0] > 300);
  const route = g.routeHeadings(0, 0, 8, 8);
  assert.ok(route && route.length >= 16, "both new outer districts remain reachable");
  assert.match(html, /const cityBlocks = gl/);
});

test("Neonhain: missions rotate through drive, sprint, relay and precision", () => {
  const { missionKind } = runGameSandbox();
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(missionKind), [
    "drive",
    "drive",
    "sprint",
    "relay",
    "precision",
    "sprint",
  ]);
});

test("Neonhain: a relay awards points only at the second checkpoint", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  for (let i = 0; i < 3; i += 1) g.placeMarker();
  assert.equal(g.state.missionKind, "relay");
  g.state.x = g.state.marker.x;
  g.state.z = g.state.marker.z;
  g.updateCar(0.016);
  assert.equal(g.state.missionKind, "relay");
  assert.equal(g.state.missionLeg, 2);
  assert.equal(g.state.score, 0);
  g.state.x = g.state.marker.x;
  g.state.z = g.state.marker.z;
  g.updateCar(0.016);
  assert.ok(g.state.score >= 100);
  assert.equal(g.state.missionKind, "precision");
});

test("Neonhain: precision mission does not pay until the car slows within the target", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.trafficCars.length = 0;
  g.parkedCars.length = 0;
  for (let i = 0; i < 4; i += 1) g.placeMarker();
  assert.equal(g.state.missionKind, "precision");
  g.state.x = g.state.marker.x;
  g.state.z = g.state.marker.z;
  g.state.vx = 0;
  g.state.vz = 14;
  g.state.speed = 14;
  g.updateCar(0.016);
  assert.equal(g.state.checkpoints, 0);
  g.state.vx = g.state.vz = g.state.speed = 0;
  g.updateCar(0.016);
  assert.equal(g.state.checkpoints, 1);
});

test("Neonhain: the handbrake does not change direction during a slow frame", () => {
  for (const direction of [-1, 1]) {
    const g = runGameSandbox();
    g.trafficCars.length = g.parkedCars.length = 0;
    Object.assign(g.state, { phase: "running", heading: 0, vx: 0, vz: direction * 0.3 });
    g.state.input.handbrake = true;
    g.updateCar(0.08);
    assert.ok(g.state.vz * direction >= 0);
    assert.ok(Math.abs(g.state.vz) < 0.3);
  }
});

test("Neonhain: the handbrake stops more gently at parking speed in rain", () => {
  const run = (weather: string) => {
    const g = runGameSandbox();
    g.trafficCars.length = g.parkedCars.length = 0;
    Object.assign(g.state, { phase: "running", heading: 0, vx: 0, vz: 0.5, weather });
    g.state.input.handbrake = true;
    g.updateCar(0.016);
    return g.state.vz;
  };
  assert.ok(run("rain") > run("clear"));
});

test("Neonhain: HUD separates distance, stages, countdown and precision hints", () => {
  const g = runGameSandbox();
  const { state, missionHudLabel } = g;
  Object.assign(state, { x: 0, z: 0, marker: { x: 30, z: 40 } });
  assert.match(missionHudLabel(), /50 m Luftlinie$/);
  Object.assign(state, { missionKind: "relay", missionLeg: 2 });
  assert.match(missionHudLabel(), /^Etappe 2\/2:/);
  Object.assign(state, { missionKind: "sprint", missionLimit: 45, missionClock: 10.1 });
  assert.match(missionHudLabel(), /50 m Luftlinie · 35 s$/);
  state.missionClock = 49;
  assert.match(missionHudLabel(), / · 0 s$/);
  Object.assign(state, { missionKind: "precision", missionLimit: null, speed: 9 });
  assert.match(missionHudLabel(), /^Stopp am Ziel:/);
  Object.assign(state, { x: 30, z: 40 });
  assert.match(missionHudLabel(), /^Jetzt bremsen:/);
  state.speed = 2.4;
  assert.match(missionHudLabel(), /^Stopp am Ziel:/);
});

test("Neonhain: checkpoint ring matches the scoring radius with a bounded reduced-motion pulse", () => {
  const { markerArrays, checkpointOpacity, MARKER_RADIUS, VERTEX_FLOATS } = runGameSandbox();
  assert.equal(markerArrays.length / VERTEX_FLOATS, 32 * 6 + 30);
  for (let i = 0; i < 32 * 6 * VERTEX_FLOATS; i += VERTEX_FLOATS) {
    const radius = Math.hypot(markerArrays[i], markerArrays[i + 2]);
    assert.ok(radius >= MARKER_RADIUS - 0.401 && radius <= MARKER_RADIUS + 0.001);
  }
  assert.equal(checkpointOpacity(0, true), checkpointOpacity(550, true));
  assert.ok(checkpointOpacity(550, false) > checkpointOpacity(0, false));
  assert.ok(checkpointOpacity(1650, false) < checkpointOpacity(0, false));
});

test("Neonhain: brake lamps and reverse lamps follow the motion, not just the pedal", () => {
  const { rearSignals, buildCar, VERTEX_FLOATS } = runGameSandbox();
  assert.equal(String(rearSignals(6, 0, { brake: true })), "1,0");
  assert.equal(String(rearSignals(0, 0.1, { brake: true })), "1,0");
  assert.equal(String(rearSignals(-2, 0, { brake: true })), "0,1");
  assert.equal(String(rearSignals(-2, 0, { gas: true })), "1,0");
  assert.equal(String(rearSignals(5, 0, { handbrake: true })), "1,0");
  assert.equal(String(rearSignals(0, 0, {})), "0,0");
  for (const id of ["kaito", "chiron", "porsche911"]) {
    const mesh = buildCar("#58d8cb", id, false);
    const materials = new Set(mesh.filter((_, n) => n % VERTEX_FLOATS === 9));
    assert.ok(materials.has(8) && materials.has(9), id);
  }
});

test("Neonhain: only rendered park grass has a blended lower-traction surface", () => {
  const g = runGameSandbox();
  assert.ok(g.parkPatches.size > 0);
  const { cx, cz, half } = g.parkPatches.values().next().value!;
  assert.equal(g.grassBlendAt(cx, cz), 1);
  assert.equal(g.grassBlendAt(cx + half, cz), 0);
  const edge = g.grassBlendAt(cx + half - 0.625, cz);
  assert.ok(edge > 0.45 && edge < 0.55);
  assert.equal(g.grassBlendAt(g.roadCenters[4], g.roadCenters[4]), 0);
  assert.equal(g.grassBlendAt(-9999, 9999), 0);
  g.colliders.length = g.parkedCars.length = g.trafficCars.length = 0;
  g.state.phase = "running";
  function accelerateAt(x: number, z: number) {
    Object.assign(g.state, { x, z, vx: 0, vz: 0, speed: 0, heading: 0 });
    g.state.input.gas = true;
    for (let i = 0; i < 10; i += 1) g.updateCar(0.016);
    return g.state.speed;
  }
  const road = accelerateAt(g.roadCenters[4], g.roadCenters[4]);
  const grass = accelerateAt(cx, cz);
  assert.ok(grass > 0 && grass < road * 0.8);
});

test("Neonhain: deliveries reward careful driving and repairs cannot undo cargo damage", () => {
  function run(impact: number) {
    const g = runGameSandbox();
    g.trafficCars.length = g.parkedCars.length = g.colliders.length = 0;
    g.state.phase = "running";
    for (let i = 0; i < 6; i += 1) g.placeMarker();
    assert.equal(g.state.missionKind, "delivery");
    g.applyImpactDamage(impact);
    // The vehicle can be repaired, but that cannot restore the fragile cargo bonus.
    g.state.damage = 0;
    assert.equal(g.state.cargoDamage, impact);
    const label = g.missionHudLabel();
    Object.assign(g.state, { x: g.state.marker.x, z: g.state.marker.z, vx: 0, vz: 0 });
    g.updateCar(0.016);
    assert.equal(g.state.checkpoints, 1);
    assert.equal(g.state.cargoDamage, 0);
    return { score: g.state.score, label };
  }
  assert.match(run(13).label, /Bonus verloren/);
  const clean = run(12);
  assert.match(clean.label, /Fracht 12\/12/);
  assert.equal(clean.score - run(13).score, 80);
});

test("Neonhain: minimap traces the actual turn, with a contrasting stroke and no fake route", () => {
  const { drawMapRoute } = runGameSandbox();
  const calls: unknown[] = [];
  const ctx = {
    save() {
      calls.push("save");
    },
    restore() {
      calls.push("restore");
    },
    beginPath() {
      calls.push("start");
    },
    moveTo(x: number, y: number) {
      calls.push(["move", x, y]);
    },
    lineTo(x: number, y: number) {
      calls.push(["line", x, y]);
    },
    lineWidth: 0,
    strokeStyle: "",
    setLineDash(dash: number[]) {
      calls.push(["dash", ...dash]);
    },
    stroke() {
      calls.push([this.lineWidth, this.strokeStyle]);
    },
  };
  const paint = (route: Array<{ x: number; z: number }> | null) =>
    drawMapRoute(ctx as unknown as CanvasRenderingContext2D, route, (n) => n * 2);
  paint(null);
  paint([{ x: 2, z: 3 }]);
  assert.deepEqual(calls, []);
  paint([
    { x: 2, z: 3 },
    { x: 5, z: 3 },
    { x: 5, z: 7 },
  ]);
  assert.deepEqual(calls, [
    "save",
    "start",
    ["move", 4, 6],
    ["line", 10, 6],
    ["line", 10, 14],
    ["dash"],
    [9, "#141824"],
    [4, "#ffd891"],
    "restore",
  ]);
});

test("Neonhain: meadow material is restricted to the same grass footprints as driving physics", () => {
  const { buildCity, VERTEX_FLOATS, GARDEN_LAWNS } = runGameSandbox();
  const { parkPatches, chunks: parkCityChunks, colliders: walls } = buildCity();
  // Lawns outside the parks belong to gardens; a fence keeps every car off them.
  const inGarden = (x: number, z: number) =>
    GARDEN_LAWNS.some(
      ([x0, z0, x1, z1]) => x > x0 - 0.7 && x < x1 + 0.7 && z > z0 - 0.7 && z < z1 + 0.7,
    );
  const grass = parkCityChunks.filter((chunk) =>
    chunk.arrays.some(
      (value, i) =>
        i % VERTEX_FLOATS === 9 &&
        value === 10 &&
        !inGarden(chunk.arrays[i - 9], chunk.arrays[i - 7]),
    ),
  );
  assert.equal(grass.length, parkPatches.size);
  assert.ok(GARDEN_LAWNS.length > 10);
  for (const [x0, z0, x1, z1] of GARDEN_LAWNS) {
    // One car width: from no side can a car roll in over the fence.
    const open = (x: number, z: number) =>
      !walls.some((c) => c.x1 > x - 0.9 && c.x0 < x + 0.9 && c.z1 > z - 0.9 && c.z0 < z + 0.9);
    for (let t = 0; t <= 1; t += 0.05) {
      const [x, z] = [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
      for (const [px, pz] of [
        [x, z0],
        [x, z1],
        [x0, z],
        [x1, z],
      ])
        assert.ok(!open(px, pz), `Zaunlücke bei ${px.toFixed(1)}, ${pz.toFixed(1)}`);
    }
  }
  for (const { cx, cz } of parkPatches.values()) {
    assert.ok(grass.some((chunk) => chunk.x === cx && chunk.z === cz));
  }
  assert.ok(html.includes("vDist < 55.0 && n.y > 0.8"));
  assert.match(htmlFlat, /Bis 12 Punkte Frachtschaden gibt es 80 Bonuspunkte/);
});

test("Neonhain: pedestrians turn smoothly at sidewalk corners and stop stepping while idle", () => {
  const g = runGameSandbox();
  const heading = g.pedestrianHeading;
  for (let edge = 0; edge < 4; edge += 1) {
    const incoming = heading({ edge, t: 0.5 });
    const halfwayAround = heading({ edge, t: 0.99 });
    const atCorner = heading({ edge, t: 1 });
    const afterCorner = heading({ edge: (edge + 1) % 4, t: 0 });
    assert.ok(incoming > halfwayAround && halfwayAround > atCorner);
    assert.ok(Math.abs(Math.cos(atCorner) - Math.cos(afterCorner)) < 1e-10);
    assert.ok(Math.abs(Math.sin(atCorner) - Math.sin(afterCorner)) < 1e-10);
  }
  g.initPedestrians();
  const p = g.pedestrians[0];
  Object.assign(p, { edge: 3, t: 0.99, speed: 0.04, stepPhase: Math.PI / 2 });
  Object.assign(g.state, g.pedestrianPos(p));
  g.updatePedestrians(0.5);
  assert.equal(g.pedestrianPose(p), 0);
  assert.equal(p.stepPhase, Math.PI / 2);
  assert.equal(p.t, 0.99);
  g.state.x = -9999;
  g.updatePedestrians(0.5);
  assert.equal(p.edge, 0);
  assert.ok(Math.abs(p.t - 0.01) < 1e-10);
  assert.notEqual(p.stepPhase, Math.PI / 2);
  assert.equal(
    g.pedestrianPose({ moving: true, stepPhase: Math.PI / 2 }),
    g.walkFrame(Math.PI / 2, true),
  );
});

test("Neonhain: traffic looks further ahead at speed and does not brake for an adjacent lane", () => {
  const g = runGameSandbox();
  assert.equal(g.trafficNeedsBrake(11, 0, 14), true);
  assert.equal(g.trafficNeedsBrake(11, 0, 4), false);
  assert.equal(g.trafficNeedsBrake(5, 7, 28), false);
  assert.equal(g.trafficNeedsBrake(-5, 0, 14), false);
  assert.equal(g.trafficNeedsBrake(6, 0, -4), false);
  const a = g.trafficCars[0];
  const b = g.trafficCars[1];
  g.trafficCars.splice(2);
  Object.assign(g.state, { x: 999, z: 999 });
  Object.assign(a, {
    x: 0,
    z: 0,
    heading: 0,
    waypointHeading: 0,
    waypoint: { x: 0, z: 80 },
    speed: 14,
    target: 14,
    stopTimer: 0,
  });
  Object.assign(b, {
    x: 7,
    z: 4,
    heading: Math.PI,
    waypoint: { x: 7, z: -80 },
    speed: 0,
    stopTimer: 90,
  });
  g.updateTraffic(0.016);
  assert.equal(a.speed, 14);
  Object.assign(b, { x: 0, z: 11 });
  g.updateTraffic(0.016);
  assert.ok(a.speed < 14);
});

test("Neonhain: three-district tour has no time limit and pays only at the finish", () => {
  const g = runGameSandbox();
  assert.equal(g.missionKind(11), "tour");
  assert.equal(g.missionKind(33), "sprint");
  g.state.phase = "running";
  for (let i = 0; i < 10; i += 1) g.placeMarker(() => 0);
  assert.equal(g.state.missionKind, "tour");
  assert.equal(g.state.missionLimit, null);
  g.state.missionClock = 90;
  const visited = new Set();
  for (let stage = 1; stage <= 3; stage += 1) {
    assert.match(g.missionHudLabel(), new RegExp("^Bezirkstour " + stage + "/3:"));
    visited.add(g.districtName(g.state.marker.x, g.state.marker.z));
    Object.assign(g.state, g.state.marker);
    g.updateCar(0.016);
    assert.equal(g.state.score, stage < 3 ? 0 : 175);
    assert.equal(g.state.checkpoints, stage < 3 ? 0 : 1);
  }
  assert.equal(visited.size, 3);
  assert.equal(g.state.missionKind, "sprint");
  assert.equal(g.state.missionLeg, 1);
  assert.match(htmlFlat, /Drei Ziele in verschiedenen Bezirken, ohne Zeitlimit/);
});

test("Neonhain: only multistage missions use a decorative segment indicator", () => {
  const { missionStageCount } = runGameSandbox();
  assert.deepEqual(
    ["drive", "relay", "tour", "sprint", "delivery"].map(missionStageCount),
    [1, 2, 3, 1, 1],
  );
  assert.match(html, /id="mission-segments" aria-hidden="true" hidden/);
  assert.match(html, /data-total="2"\] span:nth-child\(3\)/);
});

test("Neonhain: asphalt alone receives the layered puddle shader only during rain", () => {
  const match = html.match(
    /if \(vMaterial > 0\.5 && vMaterial < 1\.5\)([\s\S]+?)else if \(vMaterial > 1\.5/,
  );
  assert.ok(match);
  assert.match(match[1], /color = pavement;[\s\S]+if \(uWet > 0\.001\)/);
  assert.match(match[1], /waterEdge[\s\S]+puddle \* \(0\.25 \+ 0\.44 \* grazing\)/);
});

test("Neonhain: reversing recenters the camera smoothly without facing backward", () => {
  const { cameraLookAhead } = runGameSandbox();
  assert.equal(cameraLookAhead(7.2, -0.3, false, 1), 7.2);
  assert.equal(cameraLookAhead(7.2, -6, false, 0), 7.2);
  const firstFrame = cameraLookAhead(7.2, -6, false, 0.016);
  assert.ok(firstFrame > 6 && firstFrame < 7.2);
  const centered = cameraLookAhead(7.2, -6, false, 1);
  assert.ok(centered > 0.8 && centered < 0.85);
  assert.ok(cameraLookAhead(7.2, -2, false, 1) > centered);
  assert.ok(cameraLookAhead(centered, 5, false, 1) > 7.1);
  assert.ok(Math.abs(cameraLookAhead(7.2, -6, true, 1) - 3.8) < 0.02);
  assert.match(htmlFlat, /Beim Rückwärtsfahren rückt das Auto ins Bildzentrum/);
});

test("Neonhain: start and pause menu link to a concise guide for all mission types", () => {
  const guide = html.split('id="mission-guide"')[1]?.split("</details>")[0];
  assert.ok(guide);
  for (const label of [
    "Checkpoints",
    "Sprint",
    "Etappenrennen",
    "Präzisionsstopp",
    "Lieferungen",
    "Bezirkstour",
  ]) {
    assert.ok(guide.includes("<b>" + label + ":</b>"));
  }
  assert.match(guide, /name="neonhain-menu"/);
  assert.match(guide, /45 Sekunden/);
});

test("Neonhain: glass divisions and window ledges only affect nearby building walls", () => {
  const branch = html
    .split("else if (vMaterial > 1.5 && vMaterial < 2.5)")[1]
    ?.split("else if (vMaterial > 9.5)")[0];
  assert.ok(branch);
  assert.match(branch, /revealDetail = .*smoothstep\(25\.0, 76\.0, vDist\).*abs\(n\.y\)/);
  assert.match(branch, /paneSplit = .*glassMask/);
  assert.match(branch, /sillBand \* revealDetail/);
});

test("Neonhain: landscape stick has a dead zone and a normalized diagonal", () => {
  const { joystickAxes } = runGameSandbox() as unknown as {
    joystickAxes: (dx: number, dy: number, radius: number) => { x: number; y: number };
  };
  assert.equal(joystickAxes(1, 1, 30).x, 0);
  assert.equal(joystickAxes(1, 1, 0).y, 0);
  assert.equal(joystickAxes(-60, 0, 30).x, -1);
  const diagonal = joystickAxes(80, -80, 30);
  assert.ok(diagonal.x > 0 && diagonal.y < 0);
  assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.y) - 1) < 1e-10);
  assert.match(html, /landscapeMedia.addEventListener\?\.\("change", clearInputs\)/);
});

test("Neonhain: landscape lever routes forward and brake through the existing driving inputs", () => {
  assert.match(htmlFlat, /Fahrhebel hoch: vorwärts\. Fahrhebel runter: bremsen, dann rückwärts/);
  assert.match(html, /touchActions\.set\(event\.pointerId, leverAmount > 0 \? "gas" : "brake"\)/);
  assert.match(html, /landscapeLever\.addEventListener\(event, releaseLever\)/);
});

test("Neonhain: standard controller resolves axes, analog triggers and menu actions", () => {
  const { readStandardGamepad } = runGameSandbox() as unknown as {
    readStandardGamepad: (pad: object) => {
      x: number;
      y: number;
      gas: number;
      brake: number;
      drift: boolean;
      vehicle: boolean;
      pause: boolean;
    };
  };
  const button = (value: number) => ({ value, pressed: value > 0.5 });
  const buttons = Array.from({ length: 16 }, () => button(0));
  buttons[2] = button(1);
  buttons[3] = button(1);
  buttons[6] = button(0.03);
  buttons[7] = button(0.49);
  buttons[9] = button(1);
  const pad = readStandardGamepad({ mapping: "standard", axes: [-0.8, 0.04], buttons });
  assert.ok(pad.x < -0.5);
  assert.ok(pad.gas > 0.4 && pad.gas < 0.5);
  assert.equal(pad.brake, 0);
  assert.ok(pad.drift && pad.vehicle && pad.pause);
  assert.equal(readStandardGamepad({ mapping: "", buttons }).gas, 0);
});

test("Neonhain: map district holds near borders and its messages expire in elapsed seconds", () => {
  const g = runGameSandbox() as unknown as {
    stableDistrictSide: (value: number, previous: number | null) => number;
    updateHud: (dt: number) => void;
    state: { toastTimer: number };
  };
  assert.equal(g.stableDistrictSide(0, null), 1);
  assert.equal(g.stableDistrictSide(2.9, -1), -1);
  assert.equal(g.stableDistrictSide(-2.9, 1), 1);
  assert.equal(g.stableDistrictSide(-3, 1), -1);
  g.state.toastTimer = 2.5;
  for (let frame = 0; frame < 149; frame++) g.updateHud(1 / 60);
  assert.ok(g.state.toastTimer > 0 && g.state.toastTimer < 0.02);
  g.updateHud(0.02);
  assert.equal(g.state.toastTimer, 0);
});

test("Neonhain: road paint uses a nearby-only worn finish without glass shading", () => {
  assert.match(htmlFlat, /const roadPaintMaterial = 15/);
  assert.match(htmlFlat, /smoothstep\(15\.0,46\.0,vDist\)/);
  assert.match(htmlFlat, /materialHash\(floor\(road\*29\.0\)\)/);
  assert.match(htmlFlat, /vMaterial>13\.5 && vMaterial<14\.5/);
  assert.match(htmlFlat, /0\.61, 0\.018, 1\.73, white, roadPaintMaterial/);
});

test("Neonhain: two fuel stops and the home driveway are reachable and use the correct action", () => {
  const game = runGameSandbox();
  const regionalFuelIds = new Set(game.REGIONAL_STRIPS.map((strip) => strip.id + "-fuel"));
  const cityPlaces = game.CITY_PLACES.filter((place) => !regionalFuelIds.has(place.id));
  const cityFuel = cityPlaces.filter((place) => place.kind === "fuel");
  assert.equal(cityFuel.length, 2);
  assert.ok(cityFuel.some((place) => place.id === "central-fuel"));
  assert.ok(cityFuel.some((place) => place.id === "east-fuel"));
  const regionalFuel = game.CITY_PLACES.filter((place) => regionalFuelIds.has(place.id));
  assert.equal(regionalFuel.length, 2);
  assert.ok(regionalFuel.every((place) => place.kind === "fuel"));
  assert.equal(game.CITY_PLACES.filter((place) => place.kind === "home").length, 1);
  assert.equal(game.nearestCityPlace(0, 0), null);
  for (const place of cityPlaces) {
    assert.equal(game.nearestCityPlace(place.x, place.z)?.id, place.id);
    // Straight northbound approach corridor from the street, including full car clearance.
    const path = Array.from({ length: 16 }, (_, i) => place.z - i);
    for (const z of path) {
      const blocksCar = game.colliders.some(
        (b) => place.x - 1.1 < b.x1 && place.x + 1.1 > b.x0 && z - 2.25 < b.z1 && z + 2.25 > b.z0,
      );
      assert.equal(blocksCar, false, `${place.id} driveway at ${z}`);
    }
  }
  assert.equal(game.fuelAfterDistance(100, 42), 99);
  assert.equal(game.fuelAfterDistance(5, 800), 0);
  assert.equal(game.fuelAfterDistance(40, -5), 40);
  const fuel = game.CITY_PLACES.find((place) => place.kind === "fuel")!;
  Object.assign(game.state, { x: fuel.x, z: fuel.z, phase: "running", speed: 10, fuel: 20 });
  assert.equal(game.useCityPlace(), false);
  assert.equal(game.state.fuel, 20);
  game.state.speed = 0;
  assert.equal(game.useCityPlace(), true);
  assert.equal(game.state.fuel, 20);
  assert.equal(game.updateFuelService(1.65), true);
  assert.equal(game.state.fuel, 100);
  const home = game.CITY_PLACES.find((place) => place.kind === "home")!;
  Object.assign(game.state, { x: home.x, z: home.z, phase: "running", speed: 0 });
  assert.equal(game.useCityPlace(), true);
  assert.equal(game.state.phase, "running");
  game.updateGarageDoor(0.36);
  assert.equal(game.state.garageLift, 0.5);
  assert.ok(game.colliders.includes(game.garageGate));
  game.updateGarageDoor(0.36);
  assert.ok(!game.colliders.includes(game.garageGate));
  assert.equal(game.state.phase, "paused");
  assert.equal(game.garageMenu.open, true);
});

test("Neonhain: workshop has a reachable bay, interruption, and repairs only the vehicle", () => {
  const g = runGameSandbox();
  const w = g.CITY_PLACES.find((place) => place.kind === "workshop")!;
  assert.ok(w);
  Object.assign(g.state, {
    x: w.x,
    z: w.z,
    phase: "running",
    speed: 0,
    damage: 47,
    cargoDamage: 8,
    fuel: 34,
  });
  assert.equal(g.useCityPlace(), true);
  assert.equal(g.updateWorkshop(1), false);
  assert.equal(g.state.damage, 47);
  g.state.speed = 2;
  assert.equal(g.updateWorkshop(0.1), false);
  assert.equal(g.state.repairTime, 0);
  assert.equal(g.state.damage, 47);
  g.state.speed = 0;
  assert.equal(g.useCityPlace(), true);
  assert.equal(g.updateWorkshop(2.4), true);
  assert.equal(g.state.damage, 0);
  assert.equal(g.state.fuel, 34);
  assert.equal((g.state as unknown as { cargoDamage: number }).cargoDamage, 8);
});

test("Neonhain: optional timing is accurate, and missed timing or moving away never invents repairs or fuel", () => {
  const g = runGameSandbox();
  assert.equal(g.serviceTiming(0.44), false);
  assert.equal(g.serviceTiming(0.56), true);
  assert.equal(g.serviceTiming(0.69), false);
  const fuel = g.CITY_PLACES.find((p) => p.kind === "fuel")!;
  Object.assign(g.state, { x: fuel.x, z: fuel.z, fuel: 20, speed: 0, phase: "running" });
  assert.equal(g.useCityPlace(), true);
  assert.equal(g.updateFuelService(0.825), false);
  assert.equal(g.state.fuel, 60);
  assert.equal(g.useCityPlace(), true);
  assert.equal(g.updateFuelService(0.21), true);
  assert.equal(g.state.fuel, 100);
  g.state.fuel = 30;
  assert.equal(g.useCityPlace(), true);
  assert.equal(g.useCityPlace(), false);
  g.updateFuelService(0.55);
  const partial = g.state.fuel;
  g.state.speed = 4;
  assert.equal(g.updateFuelService(0.5), false);
  assert.equal(g.state.fuel, partial);
  const workshop = g.CITY_PLACES.find((p) => p.kind === "workshop")!;
  Object.assign(g.state, { x: workshop.x, z: workshop.z, damage: 45, speed: 0 });
  assert.equal(g.useCityPlace(), true);
  g.updateWorkshop(1.3);
  assert.equal(g.useCityPlace(), true);
  assert.equal(g.updateWorkshop(0.25), true);
  assert.equal(g.state.damage, 0);
});

test("Neonhain: parking challenge requires a real reverse orientation and uninterrupted standstill", () => {
  const g = runGameSandbox();
  const home = g.CITY_PLACES.find((p) => p.kind === "home")!;
  const bay = g.PARKING_BAY;
  assert.ok(home && bay);
  assert.equal(g.parkingAlignment(bay.x, bay.z, 0, 0).straight, false);
  assert.equal(g.parkingAlignment(bay.x + 0.75, bay.z, Math.PI, 0).centered, false);
  assert.equal(g.parkingAlignment(bay.x, bay.z, -Math.PI, 0.36).still, false);
  assert.equal(g.parkingAlignment(bay.x, bay.z, -Math.PI, 0.3).ready, true);
  Object.assign(g.state, { phase: "running", x: home.x, z: home.z, speed: 2, score: 72, fuel: 60 });
  assert.equal(g.toggleParkingChallenge(), false);
  g.state.speed = 0;
  assert.equal(g.toggleParkingChallenge(), true);
  assert.equal(g.updateParkingChallenge(0.3), false);
  assert.equal(g.state.parkingRun?.elapsed, 0);
  assert.ok(g.colliders.includes(g.garageGate));
  g.updateGarageDoor(0.72);
  assert.equal(g.state.phase, "running");
  assert.ok(!g.colliders.includes(g.garageGate));
  Object.assign(g.state, { x: bay.x, z: bay.z, heading: -Math.PI, speed: 0 });
  assert.equal(g.updateParkingChallenge(0.5), false);
  g.state.speed = 0.6;
  g.updateParkingChallenge(0.22);
  assert.equal(g.state.parkingRun?.hold, 0);
  g.state.speed = 0;
  assert.equal(g.updateParkingChallenge(0.69), false);
  assert.equal(g.updateParkingChallenge(0.02), true);
  assert.equal(g.state.parkingRun, null);
  assert.ok(g.state.parkingBest !== null && g.state.parkingBest > 1.3);
  assert.equal(g.state.score, 72);
  assert.equal(g.state.fuel, 60);
  Object.assign(g.state, { x: home.x, z: home.z });
  assert.equal(g.toggleParkingChallenge(), true);
  g.state.x += 37;
  assert.equal(g.updateParkingChallenge(0.1), false);
  assert.equal(g.state.parkingRun, null);
});

test("Neonhain: Hafenstory advances through parking, dismount, drone combat and lights", () => {
  const g = runGameSandbox();
  assert.equal(g.startHarborStory(), true);
  assert.equal(g.state.story.stage, "drive");
  const regularTarget = g.state.marker;
  Object.assign(g.state, { x: g.STORY_PARK.x, z: g.STORY_PARK.z });
  g.updateHarborStory(0.1);
  assert.equal(g.state.story.stage, "equip");
  Object.assign(g.state, { x: g.STORY_DESK.x, z: g.STORY_DESK.z, onFoot: false });
  g.updateHarborStory(0.1);
  assert.equal(g.state.story.stage, "equip");
  Object.assign(g.state, { onFoot: true });
  g.updateHarborStory(0.1);
  assert.equal(g.state.story.stage, "fight");
  assert.equal(g.hitStoryDrone(g.STORY_DESK.x, g.STORY_DESK.z), false);
  for (const d of g.state.story.drones) {
    const p = g.storyDronePoint(d);
    assert.equal(g.hitStoryDrone(p.x, p.z), true);
    assert.equal(g.hitStoryDrone(p.x, p.z), false);
  }
  assert.equal(g.state.story.stage, "return");
  Object.assign(g.state, { x: g.STORY_DESK.x + 7, z: g.STORY_DESK.z });
  g.updateHarborStory(0.1);
  assert.equal(g.state.story.stage, "return");
  Object.assign(g.state, { x: g.STORY_DESK.x, z: g.STORY_DESK.z });
  g.updateHarborStory(0.1);
  assert.equal(g.state.story.stage, "done");
  assert.equal(g.state.marker, regularTarget);
});

test("Neonhain: foot camera is over the shoulder and touch look does not jump", () => {
  const g = runGameSandbox();
  const camera = g.walkingCameraGoal(10, 20, 0);
  assert.ok(Math.abs(camera.position[0] - 10.72) < 1e-8);
  assert.equal(camera.position[1], 2.53);
  assert.ok(Math.abs(camera.position[2] - 16.45) < 1e-8);
  assert.ok(camera.look[2] > 20);
  assert.ok(g.walkingYawFromDrag(30) > 0);
  assert.equal(g.walkingYawFromDrag(300), g.walkingYawFromDrag(65));
  assert.equal(g.walkingYawFromDrag(-30), -g.walkingYawFromDrag(30));
});

test("Neonhain: island coast surrounds the road grid; harbor boats stay in water", () => {
  const g = runGameSandbox();
  assert.ok(g.WATER_LEVEL < -0.5);
  assert.equal(g.cityMapCoord(-g.WORLD_HALF), 14);
  assert.equal(g.cityMapCoord(g.WORLD_HALF), 250);
  assert.equal(new Set(g.HARBOR_BOATS.map((boat) => boat.type)).size, 2);
  assert.ok(g.HARBOR_BOATS.every((boat) => boat.z < -g.WORLD_HALF - 12));
  assert.equal(g.harborBob(2, 1, true).rise, 0);
  assert.notEqual(g.harborBob(2, 1, false).rise, g.harborBob(3, 1, false).rise);
  assert.equal(g.walkCanStand(0, -g.WORLD_HALF), false);
});

test("Neonhain: Funkwerk relay locks, loads and delivers only after stopping in the car", () => {
  const g = runGameSandbox();
  assert.equal(g.startFunkwerkStory(), false);
  g.state.relay.harborRestored = true;
  assert.equal(g.startFunkwerkStory(), true);
  assert.equal(g.storyTarget(), g.RELAY_PICKUP);
  const marker = g.state.marker;
  Object.assign(g.state, { x: g.RELAY_PICKUP.x, z: g.RELAY_PICKUP.z, speed: 0 });
  assert.equal(g.updateFunkwerkStory(0.7), false);
  g.state.speed = 2;
  assert.equal(g.updateFunkwerkStory(0.7), false);
  assert.equal(g.state.relay.hold, 0);
  Object.assign(g.state, { speed: 0, onFoot: true });
  assert.equal(g.updateFunkwerkStory(2), false);
  g.state.onFoot = false;
  assert.equal(g.updateFunkwerkStory(1.2), true);
  assert.equal(g.state.relay.stage, "deliver");
  assert.equal(g.storyTarget(), g.RELAY_DELIVERY);
  assert.equal(g.startHarborStory(), false);
  Object.assign(g.state, { x: g.RELAY_DELIVERY.x, z: g.RELAY_DELIVERY.z, phase: "paused" });
  assert.equal(g.updateFunkwerkStory(2), false);
  assert.equal(g.startFunkwerkStory(), true);
  assert.equal(g.updateFunkwerkStory(1.2), true);
  assert.equal(g.state.relay.stage, "done");
  assert.equal(g.storyTarget(), null);
  assert.equal(g.state.marker, marker);
  assert.equal(g.state.score, 0);
});

test("Neonhain: only pedestrians pass the marked quay gap; water does not support walking", () => {
  const g = runGameSandbox();
  const { x, z } = g.NORTH_QUAY;
  assert.equal(g.walkCanStand(x, z), true);
  assert.equal(g.walkCanStand(x + 2, z), false);
  assert.equal(g.walkCanStand(x + 9, z - 10), false);
  assert.equal(g.walkCanStand(x + 2, z - 11), true);
  assert.equal(g.walkCanStand(x + 2, z - 34), false);
  assert.equal(g.walkCanStand(x + 30, z - 5), false);
  for (const point of g.QUAY_WALK_STOPS) assert.equal(g.walkCanStand(point.x, point.z), true);
  Object.assign(g.state, {
    phase: "running",
    x,
    z: z + 6,
    heading: Math.PI,
    vx: 0,
    vz: -7,
    speed: 7,
  });
  for (let i = 0; i < 70; i++) g.updateCar(1 / 60);
  assert.ok(g.state.z > z + 1);
});

test("Neonhain: optional quay circuit advances only on foot in order and leaves the regular target intact", () => {
  const g = runGameSandbox();
  const marker = g.state.marker;
  assert.equal(g.startQuayTour(), true);
  assert.equal(g.quayTourTarget(), g.QUAY_WALK_ENTRY);
  assert.equal(g.updateQuayTour(), false);
  const [first, second, third] = g.QUAY_WALK_STOPS;
  Object.assign(g.state, { x: third.x, z: third.z, onFoot: true });
  assert.equal(g.updateQuayTour(), false);
  assert.equal(g.quayTourTarget(), first);
  for (const point of [first, second, third]) {
    Object.assign(g.state, { x: point.x, z: point.z });
    assert.equal(g.updateQuayTour(), true);
  }
  assert.equal(g.state.quayTour.active, false);
  assert.equal(g.state.quayTour.stop, 3);
  assert.equal(g.state.marker, marker);
  assert.equal(g.quayTourTarget(), null);
  assert.equal(g.state.score, 0);
});

test("Neonhain: harbor ferry remains offshore and meets the same berth at both ends", () => {
  const g = runGameSandbox();
  assert.ok(Math.abs(g.cruisePose(0).x - g.cruisePose(g.CRUISE_SECONDS).x) < 1e-8);
  assert.equal(g.cruisePose(0).z, g.cruisePose(g.CRUISE_SECONDS).z);
  for (let t = 0; t <= g.CRUISE_SECONDS; t += 0.1) {
    const p = g.cruisePose(t);
    assert.ok(p.z < g.NORTH_QUAY.z - 34);
    assert.ok(
      Math.min(...g.HARBOR_BOATS.map((boat) => Math.hypot(p.x - boat.x, p.z - boat.z))) > 7,
    );
  }
});

test("Neonhain: ferry boards only on foot at dock, pauses and returns without changing objectives", () => {
  const g = runGameSandbox();
  Object.assign(g.state, { phase: "running" });
  assert.equal(g.useHarborCruise(), false);
  Object.assign(g.state, { x: g.CRUISE_DOCK.x, z: g.CRUISE_DOCK.z });
  assert.equal(g.useHarborCruise(), false);
  g.state.onFoot = true;
  const marker = g.state.marker;
  assert.equal(g.canBoardCruise(), true);
  assert.equal(g.useHarborCruise(), true);
  assert.equal(g.startHarborStory(), false);
  assert.equal(g.updateHarborCruise(2), false);
  assert.equal(g.state.cruise?.elapsed, 2);
  g.state.phase = "paused";
  assert.equal(g.updateHarborCruise(7), false);
  assert.equal(g.state.cruise?.elapsed, 2);
  g.state.phase = "running";
  assert.equal(g.useHarborCruise(), true);
  assert.equal(g.state.cruise, null);
  assert.equal(g.useHarborCruise(), true);
  assert.equal(g.updateHarborCruise(g.CRUISE_SECONDS), true);
  assert.equal(g.state.cruise, null);
  assert.equal(g.state.x, g.CRUISE_DOCK.x);
  assert.equal(g.state.z, g.CRUISE_DOCK.z);
  assert.equal(g.state.onFoot, true);
  assert.equal(g.state.marker, marker);
  assert.equal(g.state.score, 0);
});

test("Neonhain: waterfront materials don't reuse road paint or put foam on the road", () => {
  const end = html.indexOf('"  if (vMaterial > 3.5 &&');
  const sea = html.slice(html.indexOf('"  if (vMaterial > 15.5 &&'), end);
  assert.match(sea, /materialNoise\(p\*0\.095/);
  assert.match(sea, /fresnel/);
  assert.match(sea, /if\(coast<9\.0 && detail>0\.0\)/);
  assert.match(sea, /coast=min\(west,east\)/);
  assert.match(sea, /if\(coast < -0\.8\) discard/);
  assert.match(sea, /channelWake\(p,uChannelNorth/);
  assert.match(sea, /channelWake\(p,uChannelSouth/);
  assert.match(html, /vMaterial > 14\.5 && vMaterial < 15\.5/);
  assert.match(html, /vMaterial > 16\.5 && vMaterial < 17\.5/);
  assert.match(html, /vMaterial > 17\.5 && vMaterial < 18\.5/);
  assert.match(html, /vMaterial > 18\.5 && vMaterial < 19\.5/);
});

test("Neonhain: traffic models vary in visible height without using player-model polygon budgets", () => {
  const g = runGameSandbox();
  const colors = g.TRAFFIC_COLORS.slice(0, 3);
  assert.deepEqual(Array.from(colors, g.trafficProfile), [
    "traffic",
    "trafficEstate",
    "trafficCompact",
  ]);
  const heights = Array.from(colors, (color) => {
    const mesh = g.buildTrafficCar(color);
    assert.ok(mesh.every(Number.isFinite));
    assert.ok(mesh.length < g.buildCar(color, "kaito").length * 0.75);
    return Math.max(...mesh.filter((_, n) => n % g.VERTEX_FLOATS === 1));
  });
  assert.ok(heights[2] < heights[0] && heights[0] < heights[1]);
});

test("Neonhain: walk has ten cycle poses and lifts only the swinging foot", () => {
  const g = runGameSandbox();
  assert.equal(g.walkFrame(19, false), 0);
  assert.equal(
    new Set(Array.from({ length: 10 }, (_, n) => g.walkFrame((n * Math.PI) / 5, true))).size,
    10,
  );
  assert.equal(g.walkFrame(0.01, true), g.walkFrame(Math.PI * 2 + 0.01, true));
  assert.equal(g.walkFrame(-Math.PI / 2, true), g.walkFrame((3 * Math.PI) / 2, true));
  assert.ok(g.limbKick(0, true).lift > 0.1);
  assert.equal(g.limbKick(Math.PI, true).lift, 0);
  assert.equal(g.limbKick(2, false).reach, 0);
  assert.ok(Math.abs(g.limbKick(Math.PI / 2, true).reach - 0.26) < 1e-8);
});

test("Neonhain: the attributed offline road atlas has a fixed RGB budget and quality fallback", () => {
  const block = /const ROAD_ATLAS_DATA =([\s\S]+?);/.exec(html);
  assert.ok(block);
  const bytes = Buffer.from(
    [...block[1].matchAll(/"([A-Za-z0-9+/=]+)"/g)].map((part) => part[1]).join(""),
    "base64",
  );
  assert.equal(bytes.length, 128 * 128 * 3);
  assert.ok(new Set(bytes).size > 60);
  assert.match(html, /roadAtlasReady && renderScale > 0\.6/);
  assert.match(html, /Rob Tuytel \/ Poly Haven, CC0/);
  assert.match(html, /gl\.generateMipmap\(gl\.TEXTURE_2D\)/);
});

test("Neonhain: licensed Linden Sedan carries four wheel meshes without changing the race hull", () => {
  const g = runGameSandbox();
  const stride = g.VERTEX_FLOATS;
  const body = g.buildLindenSedan("#46868c", false);
  assert.ok(body);
  const car = g.buildCar("#46868c", "lindenSedan");
  assert.equal(body.length / (stride * 3), 4754);
  assert.equal(car.length / (stride * 3), 7122);
  assert.ok(car.every(Number.isFinite));
  const x = car.filter((_, n) => n % stride === 0);
  const z = car.filter((_, n) => n % stride === 2);
  assert.ok(Math.max(...x) <= 1.1 && Math.min(...x) >= -1.1);
  assert.ok(Math.max(...z) <= 2.16 && Math.min(...z) >= -2.16);
  assert.match(html, /Comrade1280 \(CC BY 4\.0\)/);
});

test("Neonhain: detailed turf stays offline and grass geometry is bounded", () => {
  const block = /const GRASS_ATLAS_DATA =([\s\S]+?);/.exec(html);
  assert.ok(block);
  const bytes = Buffer.from(
    [...block[1].matchAll(/"([A-Za-z0-9+/=]+)"/g)].map((part) => part[1]).join(""),
    "base64",
  );
  assert.equal(bytes.length, 128 * 128 * 3);
  assert.match(html, /grassAtlasReady && renderScale > 0\.6/);
  assert.match(html, /uniforms\.uWind, reducedMotion\.matches/);
  const g = runGameSandbox();
  const grass = g.meadowDetailArrays();
  assert.ok(grass.every(Number.isFinite));
  assert.ok(grass.length / (g.VERTEX_FLOATS * 3) < 22000);
  assert.ok(grass.some((v, i) => i % g.VERTEX_FLOATS === 1 && v > 0.62));
});

test("Neonhain: grouped meadow blades respect the curb margin and keep deterministic colors", () => {
  const g = runGameSandbox();
  const grass = g.meadowDetailArrays();
  const stride = g.VERTEX_FLOATS;
  assert.ok(grass.length / (stride * 3) > 16000);
  assert.deepEqual(grass, g.meadowDetailArrays());
  for (let i = 0; i < grass.length; i += stride) {
    assert.ok(Math.max(Math.abs(grass[i]), Math.abs(grass[i + 2])) < 16.19);
    assert.equal(grass[i + stride - 1], 13);
  }
  assert.match(html, /float eroded = /);
});

test("Neonhain: Linden lamps keep distinct front and rear materials on the original mesh", () => {
  const g = runGameSandbox();
  const sedan = g.buildLindenSedan("#46868c", false);
  assert.ok(sedan);
  const lensVertices = { front: 0, rear: 0 };
  for (let i = 0; i < sedan.length; i += g.VERTEX_FLOATS) {
    const m = sedan[i + g.VERTEX_FLOATS - 1];
    if (m === 21) {
      assert.ok(sedan[i + 2] > 1.65);
      lensVertices.front++;
    } else if (m === 22) {
      assert.ok(sedan[i + 2] < -1.65);
      lensVertices.rear++;
    }
  }
  assert.ok(lensVertices.front > 100 && lensVertices.rear > 100);
  assert.match(html, /uRearSignal\.x\*\(0\.65\+0\.35\*band\)/);
});

test("Neonhain: park, switch to a different car, then return to the original without duplicating cars", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.trafficCars.length = 0;
  g.initParkedCars();
  const original = { x: g.state.x, z: g.state.z, heading: g.state.heading };
  const alternate = g.parkedCars[0];
  const count = g.parkedCars.length;
  assert.ok(Math.hypot(alternate.x - original.x, alternate.z - original.z) < 18);
  g.state.fuel = 38;
  g.state.damage = 21;
  Object.assign(g.state, { fuelService: { time: 1 } });
  g.toggleVehicle();
  assert.equal(g.state.onFoot, false);
  Object.assign(g.state, { fuelService: null });
  g.toggleVehicle();
  assert.equal(g.state.onFoot, true);
  assert.equal(g.parkedCars.length, count + 1);
  const own = g.parkedCars.at(-1)!;
  assert.deepEqual([own.x, own.z, own.heading], [original.x, original.z, original.heading]);
  assert.equal(own.fuel, 38);
  assert.equal(own.damage, 21);

  g.toggleVehicle();
  assert.equal(g.state.fuel, 38);
  g.toggleVehicle();
  Object.assign(g.state, { x: alternate.x - 1.8, z: alternate.z });
  g.toggleVehicle();
  assert.equal(g.state.onFoot, false);
  assert.equal(g.state.fuel, 100);
  assert.equal(g.state.damage, 0);
  assert.equal(g.state.vehicleColor, alternate.color);
  assert.equal(g.state.vehicleProfile, g.trafficProfile(alternate.color));
  assert.equal(g.parkedCars.length, count);
  assert.ok(!g.parkedCars.includes(alternate));

  g.state.fuel = 64;
  g.toggleVehicle();
  assert.equal(g.parkedCars.at(-1)?.color, alternate.color);
  assert.equal(g.parkedCars.at(-1)?.fuel, 64);
  Object.assign(g.state, { x: original.x - 1.8, z: original.z });
  g.toggleVehicle();
  assert.equal(g.state.onFoot, false);
  assert.equal(g.state.fuel, 38);
  assert.equal(g.state.damage, 21);
  assert.equal(g.parkedCars.length, count);
});

test("Neonhain: a parked car is not accessible through a solid wall", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.trafficCars.length = 0;
  g.parkedCars.length = 0;
  g.toggleVehicle();
  assert.equal(g.state.onFoot, true);
  const { x, z } = g.parkedCars[0];
  g.state.x = x - 3.2;
  g.state.z = z;
  g.colliders.push({ x0: x - 2.75, x1: x - 2.15, z0: z - 10, z1: z + 10 });
  g.toggleVehicle();
  assert.equal(g.state.onFoot, true);
  assert.equal(g.parkedCars.length, 1);
});

test("Neonhain: Tevy is an extra, offline sedan with actual separate optical geometry", () => {
  const { buildCar, CARS, VERTEX_FLOATS } = runGameSandbox();
  assert.match(html, /Tevy Family Sedan/);
  const a = buildCar(CARS.tevySedan.color, "tevySedan", false);
  const b = buildCar(CARS.tevySedan.color, "tevySedan", true);
  assert.equal(a.length / (3 * VERTEX_FLOATS), 15979);
  assert.equal((b.length - a.length) / (3 * VERTEX_FLOATS), 4 * 1177);
  const materials = new Set(a.filter((_, n) => n % VERTEX_FLOATS === 9));
  for (const id of [3, 5, 23, 24, 25]) assert.ok(materials.has(id), String(id));
  assert.ok(a.every(Number.isFinite));
  assert.notEqual(a.length, buildCar(CARS.lindenSedan.color, "lindenSedan", false).length);
});

test("Neonhain: street photo channels are packed offline and skip windows, distant scenery and Eco mode", () => {
  const match = html.match(/const STREET_ATLAS_DATA\s*=\s*([\s\S]*?);/);
  assert.ok(match);
  const fragments = [...match[1].matchAll(/"([\w+/=]+)"/g)].map(([, data]) => data);
  const pixels = Buffer.from(fragments.join(""), "base64");
  assert.equal(pixels.length, 128 * 128 * 3);
  assert.match(html, /Poly Haven: Cobblestone Pavement/);
  assert.match(html, /Painted Plaster Wall/);
  assert.match(html, /streetAtlasReady && renderScale > 0\.6/);
  assert.match(html, /1\.0-glassMask\*windowMask/);
  for (let channel = 0; channel < 3; channel += 1) {
    const data = pixels.filter((_, n) => n % 3 === channel);
    const values = new Set(data);
    assert.ok(values.size > 15);
    assert.ok(data.some((value) => value < 60) && data.some((value) => value > 190));
  }
});

test("Neonhain: night glow fades with daylight and basic WebGL can skip the pass", () => {
  const g = runGameSandbox();
  assert.equal(g.nightGlowStrength(0, 0.6), 0);
  assert.equal(g.nightGlowStrength(0, 0.85), 1);
  assert.equal(g.nightGlowStrength(1, 1.25), 0);
  const dusk = g.nightGlowStrength(0.27, 0.85);
  assert.ok(dusk > 0 && dusk < 1);
  assert.equal(g.createNightGlow(), null);
});

test("Neonhain: reflections use the actual homes and hotel instead of replaced lots", () => {
  const { facadeBounds } = runGameSandbox();
  const inside = (x: number, z: number) =>
    facadeBounds.filter((b) => Math.abs(b.x - x) < 18 && Math.abs(b.z - z) < 18);
  const hotel = inside(25, 75);
  assert.deepEqual(Array.from(hotel, (b) => b.bounds[2]).sort(), [62, 63, 65]);
  assert.equal(inside(-25, 25).length, 2);
  assert.ok(facadeBounds.every((b) => b.bounds.length === 6 && b.bounds.every(Number.isFinite)));
});

test("Neonhain: GT engine louvers and paired intakes stay within the driving envelope", () => {
  const { buildCar, VERTEX_FLOATS: stride } = runGameSandbox();
  const body = buildCar("#e8735a", "comet", false);
  const louvers = new Set<number>(),
    vents = new Set<number>();
  for (let i = 0; i < body.length; i += stride) {
    const x = body[i],
      y = body[i + 1],
      z = body[i + 2];
    assert.ok(Math.abs(x) <= 1.08 && Math.abs(z) <= 2.17);
    if (body[i + 9] !== 0) continue;
    if (z < -0.8 && y > 0.85 && Math.abs(x) < 0.6) louvers.add(z);
    if (z > 1.1 && z < 1.8 && y > 0.72 && Math.abs(x) > 0.18) vents.add(Math.sign(x));
  }
  assert.ok(louvers.size >= 8);
  assert.deepEqual([...vents].sort(), [-1, 1]);
});

test("Neonhain: original Neonpromenade, bounded street lights and an optional night start", () => {
  const g = runGameSandbox();
  assert.match(html, /<summary>Neonpromenade<\/summary>/);
  assert.match(html, /Bei Nacht hier starten/);
  assert.match(html, /material === 26\s*\? material/);
  assert.match(html, /for\(int k=0;k<3;k\+\+\)/);
  assert.match(html, /uWet > 0\.0 && n\.y > 0\.72 && uStreetDetail > 0\.5/);
  assert.match(html, /state\.phase !== "intro"\) return false/);
  assert.match(html, /function startPromenadeVisit\(\)/);
  assert.equal(g.state.timeOfDay, 0.25, "normal game still starts at the usual time");
  const block = g.buildCity().chunks.find((part) => part.x === 25 && part.z === 75);
  assert.ok(block);
  const neonFaces = block.arrays.filter((value, i) => i % g.VERTEX_FLOATS === 9 && value === 26);
  assert.ok(neonFaces.length > 150 && neonFaces.length < 2100);
});

test("Neonhain: world clock wraps across midnight and shares timing with walking and ferry", () => {
  const g = runGameSandbox();
  assert.equal(g.gameClockText(0.25), "06:00");
  assert.equal(g.gameClockText(1439 / 1440), "23:59");
  assert.equal(g.gameClockText(1), "00:00");
  assert.equal(g.selectedDayCycle("180"), 180);
  assert.equal(g.selectedDayCycle("720"), 720);
  assert.equal(g.selectedDayCycle("1440"), 1440);
  assert.equal(g.selectedDayCycle("0"), 720);
  g.state.phase = "paused";
  g.state.timeOfDay = 0.999;
  g.advanceWorldClock(2);
  assert.equal(g.state.timeOfDay, 0.999);
  g.state.phase = "running";
  g.dayCycleSelect.value = "180";
  g.advanceWorldClock(0.36);
  assert.ok(Math.abs(g.state.timeOfDay - 0.001) < 1e-8);
  const t = g.state.timeOfDay;
  g.state.onFoot = true;
  g.updateWalking(1);
  assert.ok(Math.abs(g.state.timeOfDay - t - 1 / 180) < 1e-8);
  g.state.cruise = { elapsed: 0 };
  g.updateHarborCruise(2);
  assert.ok(Math.abs(g.state.timeOfDay - t - 3 / 180) < 1e-8);
  assert.ok(g.sunDirectionAt(0.25)[0] < -0.9);
  assert.ok(g.sunDirectionAt(0.5)[1] > 0.8);
  assert.ok(g.sunDirectionAt(0.75)[0] > 0.9);
  assert.ok(g.sunDirectionAt(0)[1] < -0.8);
  assert.equal(g.twilightAt(0.5), 0);
});

test("Neonhain: cafe tables, restaurant furniture and individual pavers use bounded scene geometry", () => {
  const g = runGameSandbox();
  assert.match(html, /Fensterrahmen stehen gedeckte Tische/);
  const a: number[] = [];
  const colliders = [];
  g.buildRestaurant(a, 16, 62, 12, 12.6, 17, "#b69eb0", colliders);
  assert.equal(g.RESTAURANT_TABLES.length, 4);
  assert.equal(colliders.length, 10, "tables, bin and the modeled room walls block physically");
  assert.ok(a.length > 40000 && a.length < 230000);
  assert.ok(a.every(Number.isFinite));
  assert.match(html, /vMaterial > 26\.5 && vMaterial < 27\.5/);
  assert.match(html, /drawMesh\(restaurantGlass, townMatrix\)/);
});

test("Neonhain: fictional alert dispatches a visible virtual patrol after an NPC incident", () => {
  const g = runGameSandbox();
  assert.ok(!g.reportArcadeIncident(), "no response before gameplay");
  g.state.phase = "running";
  g.trafficCars.length = 0;
  g.pedestrians.length = 0;
  const person = { i: 4, j: 4, edge: 0, t: 0.3, moving: true };
  const position = g.pedestrianPos(person);
  g.pedestrians.push(person);
  const patrol = { x: position.x + 23, z: position.z, speed: 0, route: null, routeIndex: 0 };
  g.trafficCars.push(patrol);
  Object.assign(g.state, { x: position.x, z: position.z, onFoot: true });
  assert.equal(g.testPedestrianContact(position.x + 2, position.z, 0.6), false);
  assert.equal(g.testPedestrianContact(position.x, position.z, 0.6), true);
  assert.equal(g.state.arcadeAlert?.level, 1);
  assert.equal(g.state.arcadeAlert?.patrol, patrol);
  assert.equal(
    g.testPedestrianContact(position.x, position.z, 0.6),
    false,
    "same temporary NPC cannot retrigger",
  );
  assert.equal(g.reportArcadeIncident(), true);
  assert.equal(g.state.arcadeAlert?.level, 2);
  const left = g.state.arcadeAlert?.remaining;
  g.state.phase = "paused";
  g.updateArcadeAlert(5);
  assert.equal(g.state.arcadeAlert?.remaining, left);
  g.state.phase = "running";
  g.updateArcadeAlert(60);
  assert.equal(g.state.arcadeAlert, null);
  g.state.story.stage = "fight";
  assert.equal(g.reportArcadeIncident(), false, "do not disrupt story");
  assert.match(html, /Fahndung /);
});

test("Neonhain: an alerted virtual patrol uses the street graph rather than steering through buildings", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  Object.assign(g.state, { x: 0, z: 56 });
  g.trafficCars.length = 0;
  const patrol = {
    x: 0,
    z: 0,
    heading: 0,
    speed: 0,
    waypointHeading: 0,
    route: null,
    routeIndex: 0,
  };
  g.trafficCars.push(patrol);
  assert.ok(g.reportArcadeIncident());
  g.chooseNextWaypoint(patrol);
  assert.equal(patrol.waypointHeading, 0);
  assert.equal(patrol.waypoint.z, 50);
  assert.equal(patrol.waypoint.x, -3.5, "auch die Streife bleibt rechts");
});

test("Neonhain: enter the cafe through its door on foot without crossing the glazing", () => {
  const g = runGameSandbox();
  assert.equal(g.isCafeInterior(16, 63), true);
  assert.equal(g.isCafeInterior(16, 60), false);
  assert.equal(g.groundHeight(16, 63), 0.348);
  g.trafficCars.length = 0;
  g.parkedCars.length = 0;
  assert.equal(g.walkCanStand(16, 62), true);
  assert.equal(g.walkCanStand(16, 63.2), true);
  assert.equal(g.walkCanStand(12, 62), false);
  assert.equal(g.walkCanStand(16, 69), false);
  assert.match(html, /Speisekarte ansehen/);
  assert.match(html, /vehicleOnly: cafe/);
});

test("Neonhain: two different bounded promenade displays leave a walkable sidewalk", () => {
  const g = runGameSandbox();
  assert.match(htmlFlat, /Schaufenster Blumen und Gebäck/);
  const flowers: number[] = [];
  const bakery: number[] = [];
  g.buildPromenadeDisplay(flowers, 27.532, 63, 1.7835, "flowers");
  g.buildPromenadeDisplay(bakery, 27.532, 63, 1.7835, "bakery");
  assert.notDeepEqual(flowers, bakery);
  for (const display of [flowers, bakery]) {
    const faces = display.length / (g.VERTEX_FLOATS * 3);
    assert.ok(faces >= 200 && faces <= 1300);
    for (let i = 0; i < display.length; i += g.VERTEX_FLOATS) {
      assert.ok(Math.abs(display[i] - 27.532) < 1.01);
      assert.ok(display[i + 2] > 62.1 && display[i + 2] < 63);
    }
  }
  assert.equal(g.walkCanStand(27.532, 62.35), false);
  assert.equal(g.walkCanStand(27.532, 61.2), true);
  assert.equal(g.walkCanStand(16, 62), true);
});

test("Neonhain: north-up map arrow follows the car, walking view and boat", () => {
  const draw: { position?: number[]; rotation?: number; labels?: string[] } = {};
  const g = runGameSandbox(draw);
  // The map shows the curved town, so the arrow follows the visible street.
  const checkArrow = (gridX: number, gridZ: number) => {
    const [xx, xz, zx, zz] = g.bendSlope(g.state.x, g.state.z);
    const [wayX, wayZ] = [xx * gridX + xz * gridZ, zx * gridX + zz * gridZ];
    const [dx, dy] = [wayX / Math.hypot(wayX, wayZ), wayZ / Math.hypot(wayX, wayZ)];
    assert.ok(draw.rotation !== undefined);
    assert.ok(Math.abs(Math.sin(draw.rotation) - dx) < 1e-8);
    assert.ok(Math.abs(-Math.cos(draw.rotation) - dy) < 1e-8);
  };
  Object.assign(g.state, { x: 25, z: -30, cruise: null });
  for (const onFoot of [false, true]) {
    for (const [heading, dx, dy] of [
      [0, 0, 1],
      [Math.PI / 2, 1, 0],
      [Math.PI, 0, -1],
      [-Math.PI / 2, -1, 0],
    ]) {
      Object.assign(g.state, { heading, onFoot });
      g.drawMinimap();
      assert.deepEqual(draw.position, [132, 132]);
      checkArrow(dx, dy);
    }
  }
  Object.assign(g.state, { x: 26, z: -31 });
  g.drawMinimap();
  assert.deepEqual(draw.position, [132, 132]);
  const exact = g.trackedMapProjection(26.125, -31.625, 1.65);
  assert.equal(exact.x(26.125), 132);
  assert.equal(exact.z(-31.625), 132);
  assert.ok(Math.abs(exact.x(26.375) - 132.4125) < 1e-8);
  assert.ok(Math.abs(exact.z(-31.875) - 131.5875) < 1e-8);
  g.drawMinimap(true);
  const [seenX, seenZ] = g.bendPoint(26, -31);
  assert.deepEqual(draw.position, [g.eastMapX(seenX), g.eastMapZ(seenZ)]);
  const elapsed = g.CRUISE_SECONDS / 8;
  g.state.cruise = { elapsed };
  const boat = g.cruisePose(elapsed);
  const next = g.cruisePose(elapsed + 0.00001);
  const [boatX, boatZ] = g.bendPoint(boat.x, boat.z);
  const [nextX, nextZ] = g.bendPoint(next.x, next.z);
  const dx = nextX - boatX;
  const dy = nextZ - boatZ;
  const distance = Math.hypot(dx, dy);
  g.drawMinimap();
  assert.deepEqual(draw.position, [132, 132]);
  assert.ok(draw.rotation !== undefined);
  assert.ok(Math.abs(Math.sin(draw.rotation) - dx / distance) < 1e-4);
  assert.ok(Math.abs(-Math.cos(draw.rotation) - dy / distance) < 1e-4);
});

test("Neonhain: Straßen sind überall krumm, Kreuzungen schief und die Landebahn gerade", () => {
  const g = runGameSandbox();
  let slanted = 0;
  let crossings = 0;
  for (const x of g.roadCenters)
    for (const z of g.roadCenters) {
      const [xx, xz, zx, zz] = g.bendSlope(x, z);
      const cos = (xx * xz + zx * zz) / Math.hypot(xx, zx) / Math.hypot(xz, zz);
      if (Math.abs(90 - (Math.acos(cos) * 180) / Math.PI) > 6) slanted++;
      crossings++;
    }
  assert.ok(slanted > crossings * 0.6, `${slanted} von ${crossings} Kreuzungen sind schief`);
  for (const c of g.roadCenters)
    for (const way of [(t: number) => g.bendPoint(c, t), (t: number) => g.bendPoint(t, c)]) {
      const turns = [];
      for (let t = -150; t < 150; t += 10) {
        const [a, b] = [way(t), way(t + 10)];
        turns.push(Math.atan2(b[1] - a[1], b[0] - a[0]));
      }
      assert.ok(Math.max(...turns) - Math.min(...turns) > 0.3, `Straße ${c} ist zu gerade`);
    }
  // Every visible place belongs to exactly one place of the grid.
  for (let x = -260; x < 900; x += 13)
    for (let z = -260; z <= 260; z += 13) {
      const [a, b, c, d] = g.bendSlope(x, z);
      assert.ok(a * d - b * c > 0.15, `Falte bei ${x}, ${z}`);
      const back = g.unbendPoint(...g.bendPoint(x, z));
      assert.ok(Math.hypot(back[0] - x, back[1] - z) < 1e-3, `Rückweg bei ${x}, ${z}`);
    }
  for (const x of [840, 995, 1180]) assert.deepEqual([...g.bendPoint(x, 129)], [x, 129]);
});

test("Neonhain: geradeaus heißt geradeaus fürs Auge, Kurven werden gelenkt", () => {
  const g = runGameSandbox();
  Object.assign(g.state, { x: 0, z: -150, heading: 0, vx: 0, vz: 14, onFoot: false, cruise: null });
  const start = g.bendHeading(0, -150, 0);
  const line = g.bendPoint(0, -150);
  let steered = 0;
  for (let i = 0; i < 200; i++) {
    const mark = g.courseMark();
    g.state.x += g.state.vx * 0.05;
    g.state.z += g.state.vz * 0.05;
    g.keepCourse(mark);
    steered = Math.max(steered, Math.abs(g.state.heading));
    assert.ok(Math.abs(g.bendHeading(g.state.x, g.state.z, g.state.heading) - start) < 1e-6);
  }
  const [x, z] = g.bendPoint(g.state.x, g.state.z);
  const [dx, dz] = [x - line[0], z - line[1]];
  assert.ok(
    Math.abs(dx * Math.cos(start) - dz * Math.sin(start)) < 2,
    "die Fahrt bleibt eine Linie",
  );
  assert.ok(steered > 0.2, "die Straße biegt unter dem Auto weg");
  // A jump to another place keeps the heading that the caller has set.
  const mark = g.courseMark();
  Object.assign(g.state, { x: 100, z: 100, heading: 1 });
  g.keepCourse(mark);
  assert.equal(g.state.heading, 1);
});

test("Neonhain: lange Wände und Gehwege folgen der Kurve ohne Lücken", () => {
  const g = runGameSandbox();
  const corner = (x: number, y: number, z: number) => [x, y, z, 0, 0, 1, 0.5, 0.4, 0.3, 2];
  const wall = new Float32Array(
    [
      [0, 0],
      [60, 0],
      [60, 9],
      [0, 0],
      [60, 9],
      [0, 9],
    ].flatMap(([x, y]) => corner(x, y, 20)),
  );
  const fine = g.fitBend(wall, 4, 0.03);
  const F = g.VERTEX_FLOATS;
  assert.ok(fine.length > wall.length * 5 && fine.length < wall.length * 60);
  const edges = new Map<string, number>();
  let area = 0;
  for (let s = 0; s < fine.length; s += F * 3) {
    const p = [0, 1, 2].map((k) => [fine[s + k * F], fine[s + k * F + 1]]);
    area +=
      Math.abs(
        (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]),
      ) / 2;
    for (let k = 0; k < 3; k++) {
      const [a, b] = [p[k], p[(k + 1) % 3]];
      assert.ok(Math.abs(a[0] - b[0]) <= 16.01, "keine lange Kante bleibt übrig");
      const key = [a, b]
        .map((q) => q.join(","))
        .sort()
        .join("|");
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
    for (let k = 0; k < 3; k++) assert.equal(fine[s + k * F + 9], 2);
  }
  assert.ok(Math.abs(area - 540) < 0.01);
  for (const [key, uses] of edges) {
    if (uses === 2) continue;
    const [a, b] = key.split("|").map((q) => q.split(",").map(Number));
    const rim =
      [0, 60].some((x) => a[0] === x && b[0] === x) || [0, 9].some((y) => a[1] === y && b[1] === y);
    assert.ok(rim, `Lücke an ${key}`);
  }
  // Collinear slivers must not be cut forever.
  const sliver = new Float32Array(
    [
      [-100, -150],
      [-104.2, -154.2],
      [-112.5, -162.5],
    ].flatMap(([x, z]) => corner(x, 0, z)),
  );
  assert.ok(g.fitBend(sliver, 3, 0.03).length < 40000);
});

test("Neonhain: dock job needs foot combat, collecting and handing off the crate", () => {
  const g = runGameSandbox();
  assert.match(html, /Hafenauftrag · Heißes Frachtgut/);
  assert.ok(g.walkCanStand(g.DOCK_JOB_PICKUP.x, g.DOCK_JOB_PICKUP.z));
  assert.ok(g.walkCanStand(g.DOCK_JOB_DROP.x, g.DOCK_JOB_DROP.z));
  assert.ok(g.startDockJob());
  assert.equal(g.startHarborStory(), false);
  assert.deepEqual(g.storyTarget(), g.DOCK_JOB_PICKUP);
  Object.assign(g.state, g.DOCK_JOB_PICKUP, { onFoot: false });
  g.updateDockJob(0.1);
  assert.equal(g.state.dockJob.stage, "approach");
  Object.assign(g.state, { onFoot: true });
  g.updateDockJob(0.1);
  assert.equal(g.state.dockJob.stage, "guards");
  assert.equal(g.dockJobActionLabel(), null);
  g.updateDockJob(4);
  for (const drone of g.state.dockJob.drones) {
    const point = g.storyDronePoint(drone, g.state.dockJob.elapsed);
    assert.ok(g.hitStoryDrone(point.x, point.z));
  }
  assert.equal(g.state.dockJob.stage, "pickup");
  Object.assign(g.state, g.DOCK_JOB_PICKUP, { onFoot: true });
  assert.match(g.dockJobActionLabel() ?? "", /Schmuggelkiste nehmen/);
  assert.ok(g.useCityPlace());
  assert.deepEqual(g.storyTarget(), g.DOCK_JOB_DROP);
  const score = g.state.score;
  assert.equal(g.dockJobActionLabel(), null);
  Object.assign(g.state, g.DOCK_JOB_DROP);
  assert.match(g.dockJobActionLabel() ?? "", /Kiste übergeben/);
  assert.ok(g.useCityPlace());
  assert.equal(g.state.score, score + 250);
  assert.equal(g.state.dockJob.stage, "done");
  assert.equal(g.state.relay.harborRestored, false);
  assert.equal(g.dockJobActionLabel(), null);
  assert.ok(g.startDockJob());
  assert.equal(g.state.dockJob.drones.filter((d) => d.enabled).length, 2);
});

test("Neonhain: dock route keeps a ground ring while the beacon fades nearby", () => {
  const { buildMarker, dockBeaconVisibility, VERTEX_FLOATS } = runGameSandbox();
  assert.equal(dockBeaconVisibility(0), 0);
  assert.equal(dockBeaconVisibility(8), 0);
  assert.equal(dockBeaconVisibility(17), 0.5);
  assert.equal(dockBeaconVisibility(26), 1);
  assert.equal(dockBeaconVisibility(200), 1);
  const ring = buildMarker(1.65, false);
  assert.equal(ring.length, 32 * 6 * VERTEX_FLOATS);
  for (let i = 0; i < ring.length; i += VERTEX_FLOATS) {
    assert.equal(ring[i + 1], 0.045);
    assert.ok(Math.hypot(ring[i], ring[i + 2]) <= 1.65 + 1e-8);
  }
});

test("Neonhain: Nordkai-Fußweg verbindet Straße, Durchgang und drei Stege", () => {
  const boxCalls = vm.runInNewContext(`
    const NORTH_QUAY = { x: 174, z: -207 };
    const QUAY_PIERS = [{ offset: -25 }, { offset: 2 }, { offset: 26 }];
    const boxes = [];
    function pushBox(_, ...box) { boxes.push(box); }
    ${inlineJs.slice(inlineJs.indexOf("function buildQuayWayfinding("), inlineJs.indexOf("function buildCity("))}
    buildQuayWayfinding([], 15);
    JSON.stringify(boxes);
  `);
  const marks: Array<[number, number, number, number, number, number, string, number?]> =
    JSON.parse(boxCalls);
  const stripes = marks.filter((mark) => mark[7] === 15);
  assert.equal(stripes.length, 12);
  for (const [x, y, z, width, height, depth] of stripes) {
    assert.equal(x, 174);
    assert.ok(z - depth / 2 > -206 && z + depth / 2 < -194);
    assert.ok(Math.abs(z + 200) > depth / 2 + 0.12);
    assert.ok(width > 2 && y + height < 0.04);
  }
  for (const pierX of [149, 176, 200]) {
    const entrance = marks.filter(([x, , z]) => Math.abs(x - pierX) < 1 && z < -213);
    assert.equal(entrance.length, 4);
  }
  assert.match(inlineJs, /buildQuayWayfinding\(a, roadPaintMaterial\)/);
});

test("Neonhain: A1 verbindet Altstadt, Seebrücke, zwei Orte und Flughafen Ost", () => {
  const map: { position?: number[]; rotation?: number; labels?: string[] } = {};
  const g = runGameSandbox(map);
  g.parkedCars.length = 0;
  g.trafficCars.length = 0;
  g.eastTraffic.length = 0;
  g.state.phase = "running";
  const drive = (x: number, z: number, yaw: number, reached: () => boolean) => {
    Object.assign(g.state, { x, z, heading: yaw, vx: 0, vz: 0, fuel: 100, weather: "clear" });
    Object.assign(g.state.input, { gas: true, brake: false, steerLeft: false, steerRight: false });
    for (let frame = 0; frame < 4300 && !reached(); frame++) g.updateCar(1 / 60);
    assert.ok(reached(), `Straße bei ${g.state.x.toFixed(1)}, ${g.state.z.toFixed(1)} blockiert`);
    assert.equal(g.state.damage, 0);
  };
  drive(188, -3.4, Math.PI / 2, () => g.state.x > 980);
  drive(436, 3.4, -Math.PI / 2, () => g.state.x < 198);
  drive(627, -3, Math.PI, () => g.state.z < -111);
  assert.equal(g.districtName(g.state.x, g.state.z), "Wellenstadt");
  drive(627, 3, 0, () => g.state.z > 111);
  assert.equal(g.districtName(g.state.x, g.state.z), "Sonnenfeld");
  drive(995, 3, 0, () => g.state.z > 128);
  assert.equal(g.districtName(g.state.x, g.state.z), "Flughafen Ost");
  drive(995, 129, Math.PI / 2, () => g.state.x > 1185);

  g.drawMinimap();
  assert.deepEqual(map.position, [132, 132]);
  g.drawMinimap(true);
  assert.ok(map.position && map.position[0] > 232 && map.position[0] < 264);
  assert.ok(map.position && map.position[1] > 175 && map.position[1] < 210);
  assert.ok(g.walkCanStand(207, -3.4));
  assert.ok(g.walkCanStand(510, -3.4));
  assert.ok(g.walkCanStand(350, -15), "Auffahrt zur Skyline");
  assert.ok(!g.walkCanStand(230, -15));
  assert.ok(!g.walkCanStand(480, -15));
  // The new beaches deliberately extend the playable land beyond the old road-grid border.
  assert.ok(g.naturalCoastAt(220, 100));
  assert.ok(g.walkCanStand(220, 100));
  assert.ok(g.naturalCoastAt(1230, 129));
  // Real sea remains non-walkable outside both expanded coasts, and bridge lanes still work.
  assert.ok(!g.walkCanStand(320, 28) && !g.walkCanStand(480, 100));
  assert.ok(!g.walkCanStand(1350, 129));
});

test("Neonhain: zehn Häuser und Terminal haben echte Türen und Innenraum-Aktionen", () => {
  const g = runGameSandbox();
  assert.equal(g.EAST_VENUES.length, 11);
  g.parkedCars.length = 0;
  g.trafficCars.length = 0;
  Object.assign(g.state, { phase: "running", onFoot: true, cruise: null });
  assert.equal(g.EAST_VENUES.filter((p) => p.kind === "clothes").length, 2);
  assert.equal(g.EAST_VENUES.filter((p) => p.kind === "restaurant").length, 2);
  for (const p of g.EAST_VENUES) {
    for (const extra of [-1.6, -0.5, 0, 0.6, 1.65]) {
      assert.ok(g.walkCanStand(p.x, p.z + p.facing * (p.depth / 2 + extra)), p.id);
    }
    const front = p.z + (p.facing * p.depth) / 2;
    assert.ok(!g.walkCanStand(p.x + 2.4, front), p.id + " Fenster");
    assert.ok(
      g.colliders.some(
        (b) => b.vehicleOnly && b.x0 < p.x && b.x1 > p.x && b.z0 < front && b.z1 > front,
      ),
    );
    assert.equal(g.eastVenueAt(p.x, p.z)?.id, p.id);
    assert.equal(g.eastVenueAt(p.x, front + p.facing * 1.1), null);
  }
  const shop = g.EAST_VENUES.find((p) => p.kind === "clothes")!;
  Object.assign(g.state, { x: shop.x, z: shop.z });
  assert.equal(g.useCityPlace(), true);
  assert.equal(g.getEastOutfit(), 1);
  assert.equal(g.useCityPlace(), true);
  assert.equal(g.getEastOutfit(), 2);
  const restaurant = g.EAST_VENUES.find((p) => p.kind === "restaurant")!;
  Object.assign(g.state, { x: restaurant.x, z: restaurant.z, score: 0 });
  assert.equal(g.useCityPlace(), true);
  assert.equal(g.useCityPlace(), true);
  assert.equal(g.state.score, 35, "nur eine Belohnung pro Restaurant und Lauf");
  const atelier = g.EAST_VENUES.find((p) => p.kind === "arcade")!;
  assert.equal(atelier.z, shop.z);
  assert.equal(restaurant.z, shop.z);
  assert.equal(atelier.facing, shop.facing);
  assert.equal(restaurant.facing, shop.facing);
  Object.assign(g.state, { x: atelier.x, z: atelier.z });
  assert.equal(g.getEastDesignSelection(), 0);
  assert.equal(g.useCityPlace(), true);
  assert.equal(g.getEastDesignSelection(), 1);
  assert.equal(g.state.score, 35);
  assert.equal(g.getEastOutfit(), 2);
});

test("Neonhain: achtzehn Ostregion-Autos mit vierzehn Modellen, echter Einstieg und Wechsel", () => {
  const g = runGameSandbox();
  g.trafficCars.length = 0;
  g.initParkedCars();
  const cars = g.parkedCars.filter((p) => p.x > g.WORLD_HALF);
  assert.equal(cars.length, 30);
  const models = new Set(cars.map((p) => p.model));
  assert.equal(models.size, 14);
  for (const id of ["porscheTaycan", "porscheCayenne", "mercedesC", "mercedesG"]) {
    assert.ok(models.has(id));
  }
  for (const pc of cars) {
    const rx = 2.25 * Math.abs(Math.sin(pc.heading)) + 1.05 * Math.abs(Math.cos(pc.heading));
    const rz = 2.25 * Math.abs(Math.cos(pc.heading)) + 1.05 * Math.abs(Math.sin(pc.heading));
    assert.ok(
      g.colliders.every(
        (b) => pc.x + rx <= b.x0 || pc.x - rx >= b.x1 || pc.z + rz <= b.z0 || pc.z - rz >= b.z1,
      ),
      pc.model,
    );
    assert.ok(
      [-1, 1].some((side) =>
        g.walkCanStand(
          pc.x + Math.cos(pc.heading) * 1.8 * side,
          pc.z - Math.sin(pc.heading) * 1.8 * side,
        ),
      ),
      pc.model,
    );
  }
  const car = cars.find((p) => p.model === "chiron")!;
  Object.assign(g.state, {
    x: car.x,
    z: car.z + 1.8,
    heading: 0,
    onFoot: true,
    phase: "running",
    speed: 0,
  });
  g.toggleVehicle();
  assert.equal(g.state.onFoot, false);
  assert.equal(g.state.carId, "chiron");
  assert.ok(!g.parkedCars.includes(car));
  g.toggleVehicle();
  assert.equal(g.state.onFoot, true);
  assert.ok(g.parkedCars.some((p) => p.model === "chiron" && p.x === car.x && p.z === car.z));
});

test("Neonhain: Frachtbrief, Arcade-Flug, kontrollierte Landung und Belohnung in Wellenstadt", () => {
  const g = runGameSandbox();
  const lounge = g.EAST_VENUES.find((p) => p.kind === "lounge")!;
  Object.assign(g.state, { x: lounge.x, z: lounge.z, phase: "running", onFoot: true, score: 0 });
  assert.equal(g.useCityPlace(), true);
  assert.equal(g.getAirportDelivery(), "waiting");
  const airport = g.AIRPORT_HELIPAD;
  Object.assign(g.state, { x: airport.x + 3.8, z: airport.z });
  assert.equal(g.useCityPlace(), true);
  assert.equal(g.getAirportDelivery(), "carrying");
  for (let i = 0; i < 180; i++) g.updateEastFlight(1 / 60);
  assert.equal(g.getAirFlight()?.height, 33);
  assert.equal(g.getAirFlight()?.stage, "free");
  g.state.input.gas = true;
  const target = g.WELLEN_HELIPAD;
  for (let i = 0; i < 2200 && Math.hypot(g.state.x - target.x, g.state.z - target.z) > 20; i++)
    g.updateEastFlight(1 / 60);
  g.state.input.gas = false;
  for (let i = 0; i < 180; i++) g.updateEastFlight(1 / 60);
  assert.ok(Math.hypot(g.state.x - target.x, g.state.z - target.z) < 7.5);
  assert.equal(g.useCityPlace(), true);
  assert.equal(g.getAirFlight()?.stage, "landing");
  for (let i = 0; i < 200 && g.getAirFlight(); i++) g.updateEastFlight(1 / 60);
  assert.equal(g.getAirFlight(), null);
  assert.equal(g.getAirportDelivery(), "done");
  assert.equal(g.state.score, 180);
  assert.ok(g.walkCanStand(g.state.x, g.state.z));
  assert.equal(g.useCityPlace(), true);
  g.recoverPlayer();
  assert.equal(g.getAirFlight(), null);
  assert.equal(g.state.score, 180);
});

test("Neonhain: A1 und Oststädte haben begrenzten, gegenläufigen Verkehr ohne Gleis in Wänden", () => {
  const g = runGameSandbox();
  assert.equal(g.EAST_ROAD_LOOPS.length, 7);
  for (const [density, expected] of [
    [4, 20],
    [8, 36],
    [12, 47],
  ]) {
    g.initEastTraffic(density);
    assert.equal(g.eastTraffic.length, expected);
    assert.ok(g.eastTraffic.some((car) => car.x < 520 && car.z > 0 && Math.sin(car.heading) > 0.9));
    assert.ok(
      g.eastTraffic.some((car) => car.x < 520 && car.z < 0 && Math.sin(car.heading) < -0.9),
    );
    assert.ok(g.eastTraffic.some((car) => car.z < -62));
    assert.ok(g.eastTraffic.some((car) => car.z > 62));
  }
  for (const loop of g.EAST_ROAD_LOOPS) {
    for (let d = 0; d < loop.length; d += 2.73) {
      const pose = g.eastRoadPose(loop, d);
      assert.ok(
        g.colliders.every(
          (wall) =>
            pose.x + 2.4 < wall.x0 ||
            pose.x - 2.4 > wall.x1 ||
            pose.z + 2.4 < wall.z0 ||
            pose.z - 2.4 > wall.z1 ||
            !g.nbSat(
              { x: pose.x, z: pose.z, h: pose.heading, hl: 2.05, hw: 0.95 },
              {
                x: (wall.x0 + wall.x1) / 2,
                z: (wall.z0 + wall.z1) / 2,
                h: 0,
                hl: (wall.z1 - wall.z0) / 2,
                hw: (wall.x1 - wall.x0) / 2,
              },
            ),
        ),
        `unpassierbare Wegspur bei x ${pose.x.toFixed(1)} z ${pose.z.toFixed(1)}`,
      );
    }
    assert.ok(g.eastRoadPose(loop, 1).limit < loop.cruise);
    assert.equal(g.eastRoadPose(loop, loop.length + 1).x, g.eastRoadPose(loop, 1).x);
  }
  g.initEastTraffic(8);
  const ahead = g.eastTraffic.find((x) => x.x > 300 && x.x < 950 && Math.sin(x.heading) > 0.95)!;
  const before = ahead.speed;
  Object.assign(g.state, {
    x: ahead.x + 5.3,
    z: ahead.z,
    speed: 0,
    onFoot: true,
    phase: "running",
  });
  g.updateTraffic(1 / 30);
  assert.ok(ahead.speed < before, "wartet vor einem Hindernis auf der eigenen Spur");
  g.initEastTraffic(8, g.state);
  assert.ok(g.eastTraffic.every((x) => Math.hypot(x.x - g.state.x, x.z - g.state.z) >= 13));
});

test("Neonhain: Supersportwagen erreicht A1-Tempo ohne Tempo-Bonus auf Stadtstraßen", () => {
  const g = runGameSandbox();
  g.trafficCars.length = g.parkedCars.length = g.eastTraffic.length = 0;
  g.activateVehicle("chiron", "#bac5d2");
  Object.assign(g.state, {
    x: 275,
    z: -4.1,
    heading: Math.PI / 2,
    phase: "running",
    speed: 0,
    vx: 0,
    vz: 0,
    onFoot: false,
    fuel: 100,
    weather: "clear",
    missionLimit: null,
  });
  assert.equal(g.motorwayBoost(150, -4.1, 1), 0);
  assert.equal(g.motorwayBoost(690, -42, 1), 0);
  assert.equal(g.motorwayBoost(690, -4.1, 0), 0);
  assert.equal(g.motorwayBoost(690, -4.1, 1), 1);
  assert.ok(g.motorwayBoost(1176, -4.1, 1) < 0.3);
  g.state.input.gas = true;
  let peak = 0;
  for (let i = 0; i < 1600 && g.state.x < 1080; i++) {
    g.updateCar(1 / 30);
    peak = Math.max(peak, g.state.speed * g.KMH_FACTOR);
  }
  assert.ok(peak >= 240 && peak < 295, `A1-Testtempo: ${peak.toFixed(1)} km/h`);
  assert.equal(g.state.damage, 0);
  assert.ok(g.state.x >= 1080);
  g.resetCarOnRoad();
  assert.ok(g.state.x > g.WORLD_HALF && Math.abs(g.state.z) < 11);
});

test("Neonhain: zwei Kanalboote bleiben zwischen den Inseln außerhalb der Brücke", () => {
  const g = runGameSandbox();
  assert.equal(g.CHANNEL_VESSELS.length, 2);
  assert.notEqual(g.CHANNEL_VESSELS[0].type, g.CHANNEL_VESSELS[1].type);
  for (const [i, vessel] of g.CHANNEL_VESSELS.entries()) {
    for (let t = 0; t < 300; t += 1.7) {
      const pose = g.channelVesselPose(vessel, t);
      assert.ok(pose.x > g.WORLD_HALF + 20 && pose.x < 490);
      assert.ok(i === 0 ? pose.z < -32 : pose.z > 32);
      assert.ok(Math.abs(Math.hypot(pose.fx, pose.fz) - 1) < 1e-10);
      const next = g.channelVesselPose(vessel, t + 0.001);
      assert.ok((next.x - pose.x) * pose.fx + (next.z - pose.z) * pose.fz > 0);
    }
    assert.deepEqual(g.channelVesselPose(vessel, 0), g.channelVesselPose(vessel, 0));
  }
});

test("Neonhain: zwanzig Ost-Fassadenabschnitte halten Fenster, Innenräume und Fußwege begrenzt", () => {
  const g = runGameSandbox();
  const grouped = g.buildCity().chunks.filter((chunk) => chunk.scope === "east-facade");
  assert.equal(grouped.filter((chunk) => chunk.z < 0).length, 10);
  assert.equal(grouped.filter((chunk) => chunk.z > 0).length, 10);
  const materials = new Set<number>();
  for (const chunk of grouped) {
    assert.ok(
      // Two whole houses each: round corners, moulded window frames, ivy and curved gables.
      chunk.arrays.length / g.VERTEX_FLOATS < 38000,
      "Begrenzte Geometrie pro Gruppe: " + chunk.arrays.length / g.VERTEX_FLOATS,
    );
    for (let i = 9; i < chunk.arrays.length; i += g.VERTEX_FLOATS) materials.add(chunk.arrays[i]);
  }
  assert.ok(materials.has(30) && materials.has(31), "Wohnlicht und Putz sind eigene Materialien");
  assert.equal(g.EAST_VENUES.length, 11);
  g.parkedCars.length = g.trafficCars.length = g.eastTraffic.length = 0;
  assert.equal(g.EAST_STREET_WALKERS.length, 8);
  for (const w of g.EAST_STREET_WALKERS) {
    for (let dt = 0; dt < 85; dt += 1.7) {
      const pose = g.eastWalkerPose(w, dt);
      assert.ok(g.walkCanStand(pose.x, pose.z), "Fußweg kollidiert");
      assert.ok(Math.abs(pose.z) >= 103.9, "Fußgänger bleibt neben der Fahrbahn");
    }
  }
});

test("Neonhain: Cabrio, Geländewagen und Elektro-Coupé haben unterschiedliche Meshes und sind fahrbar", () => {
  const g = runGameSandbox();
  const ids = ["marinaSpyder", "kammSUV", "vortexEV"];
  const height = (model: string) => {
    const mesh = g.buildCar(g.CARS[model].color, model, false);
    assert.ok(mesh.every(Number.isFinite));
    let y = 0;
    for (let i = 1; i < mesh.length; i += g.VERTEX_FLOATS) y = Math.max(y, mesh[i]);
    return [y, mesh.length];
  };
  const [roadster, suv, coupe] = ids.map(height);
  assert.ok(roadster[0] > 1.32 && roadster[0] < 1.47, "offener Sitzbereich statt Dach");
  assert.ok(suv[0] > 1.87 && suv[0] < 2.12, "Dachreling und höhere Kabine");
  assert.ok(coupe[0] > 1.22 && coupe[0] < 1.35, "niedriges Coupé-Dach");
  assert.equal(new Set([roadster[1], suv[1], coupe[1]]).size, 3);
  assert.ok(g.CARS.vortexEV.accel > g.CARS.kammSUV.accel);
  assert.ok(g.CARS.kammSUV.grip > g.CARS.marinaSpyder.grip);

  g.trafficCars.length = g.eastTraffic.length = 0;
  g.initParkedCars();
  for (const id of ids) {
    const locations = g.parkedCars.filter((p) => p.model === id);
    assert.ok(locations.some((p) => p.x < g.WORLD_HALF));
    const car = locations.find((p) => p.x > g.WORLD_HALF)!;
    assert.ok(car);
    Object.assign(g.state, { x: car.x, z: car.z + 1.8, onFoot: true, phase: "running", speed: 0 });
    g.toggleVehicle();
    assert.equal(g.state.carId, id);
    assert.equal(g.state.onFoot, false);
    g.toggleVehicle();
    assert.equal(g.state.onFoot, true);
    assert.ok(g.parkedCars.some((p) => p.model === id && p.x === car.x && p.z === car.z));
  }
});

test("Neonhain: acht möblierte Ost-Straßeninseln halten Gehwege und Eingänge frei", () => {
  const g = runGameSandbox();
  const grouped = g.buildCity().chunks.filter((chunk) => Math.abs(chunk.z) === 122.16);
  assert.equal(grouped.length, 8);
  assert.equal(g.EAST_STREET_STOPS.filter((s) => s[2] === "flowers").length, 4);
  g.parkedCars.length = g.trafficCars.length = g.eastTraffic.length = 0;
  for (const [x, side] of g.EAST_STREET_STOPS) {
    const mesh = grouped.find((p) => p.x === x && Math.sign(p.z) === side)?.arrays;
    assert.ok(mesh && mesh.length > 500 && mesh.length / g.VERTEX_FLOATS < 4200);
    for (const dx of [-3, -1.5, 0, 1.5, 3]) {
      assert.ok(g.walkCanStand(x + dx, side * 119.18), "durchgehender Gehweg");
      assert.ok(g.walkCanStand(x + dx, side * 112), "freie Fahrbahn");
    }
    assert.equal(g.walkCanStand(x - 0.88, side * 122.24), false, "Bank kollidiert");
  }
  for (const venue of g.EAST_VENUES) {
    const outside = venue.z + venue.facing * (venue.depth / 2 + 0.72);
    assert.ok(g.walkCanStand(venue.x, outside), "Eingang frei: " + venue.id);
  }
});

test("Neonhain: vier Zebrastreifen verbinden Gehwege ohne zusätzliche Hindernisse", () => {
  const g = runGameSandbox();
  assert.equal(g.EAST_CROSSING_X.length, 2);
  g.parkedCars.length = g.trafficCars.length = g.eastTraffic.length = 0;
  for (const x of g.EAST_CROSSING_X) {
    for (const side of [-1, 1]) {
      const strip: number[] = [];
      g.buildEastCrossing(strip, x, side);
      assert.ok(strip.length / g.VERTEX_FLOATS < 1500);
      assert.equal(strip.filter((v, i) => i % g.VERTEX_FLOATS === 9 && v === 15).length, 11 * 6);
      for (let z = 104; z < 119.5; z += 0.5) assert.ok(g.walkCanStand(x, side * z));
    }
  }
});

test("Neonhain: sechs begrünte Innenhöfe mit durchgängigen Wegen und begrenztem Mesh", () => {
  const g = runGameSandbox();
  const gardens = g.buildCity().chunks.filter((c) => Math.abs(c.z) === g.EAST_COURTYARD_Z);
  assert.equal(gardens.length, 6);
  g.parkedCars.length = g.trafficCars.length = g.eastTraffic.length = 0;
  for (const { x, z, arrays } of gardens) {
    assert.ok(g.EAST_COURTYARD_X.includes(x));
    assert.ok(arrays.length / g.VERTEX_FLOATS < 10000);
    assert.ok(arrays.every(Number.isFinite));
    const plants = arrays.filter((v, i) => i % g.VERTEX_FLOATS === 9 && v === 12);
    assert.ok(plants.length > 200);
    for (let d = 120; d <= 143; d += 0.75)
      assert.ok(g.walkCanStand(x, Math.sign(z) * d), "Mittelweg bleibt frei: " + x + " / " + z);
  }
});

test("Neonhain: beide vorhandenen Flugzeuge sind benutzbar, startbar und wiedereinstiegsfähig", () => {
  const g = runGameSandbox();
  assert.equal(g.AIRPORT_PLANES.length, 2);
  for (const plane of g.AIRPORT_PLANES) {
    Object.assign(g.state, { x: plane.x + 3.65, z: plane.z - 5.3, phase: "running", onFoot: true });
    assert.ok(g.colliders.includes(plane.hull));
    assert.equal(g.useCityPlace(), true);
    assert.ok(!g.colliders.includes(plane.hull));
    assert.equal(g.getAirFlight()?.kind, "plane");
    assert.equal(g.getAirFlight()?.stage, "taxi");
    for (let i = 0; i < 1100 && g.getAirFlight()?.stage !== "free"; i++) g.updateEastFlight(1 / 60);
    assert.equal(g.getAirFlight()?.height, 53);
    assert.equal(g.getAirFlight()?.stage, "free");
    const x = g.state.x;
    g.state.input.gas = true;
    for (let i = 0; i < 36; i++) g.updateEastFlight(1 / 60);
    assert.ok(Math.abs(g.state.x - x) > 15);
    assert.equal(g.useCityPlace(), true);
    assert.equal(g.getAirFlight()?.stage, "landing");
    for (let i = 0; i < 1100 && g.getAirFlight(); i++) g.updateEastFlight(1 / 60);
    assert.equal(g.getAirFlight(), null);
    assert.ok(g.colliders.includes(plane.hull));
    assert.ok(g.walkCanStand(g.state.x, g.state.z));
    assert.equal(g.getAirportDelivery(), "unstarted", "Flugzeug startet keine Heli-Mission");
    assert.equal(g.useCityPlace(), true);
    g.recoverPlayer();
    assert.equal(g.getAirFlight(), null);
    assert.ok(g.colliders.includes(plane.hull));
  }
});

test("Neonhain: langsamen Verkehr anhalten, einsteigen und dasselbe Auto wieder parken", () => {
  const g = runGameSandbox();
  g.parkedCars.length = g.trafficCars.length = 0;
  g.initEastTraffic(9);
  const car = g.eastTraffic.find((c) => c.x > 790 && c.x < 970 && Math.abs(c.z) < 12)!;
  assert.ok(car);
  g.eastTraffic.splice(0, g.eastTraffic.length, car);
  car.speed = 8;
  const door = () => [car.x + Math.cos(car.heading) * 1.8, car.z - Math.sin(car.heading) * 1.8];
  const [x, z] = door();
  Object.assign(g.state, { x, z, phase: "running", onFoot: true, speed: 0 });
  g.toggleVehicle();
  assert.ok((car.boardWait ?? 0) > 4);
  assert.ok(g.state.onFoot, "kein Einstieg in ein fahrendes Auto");
  for (let i = 0; i < 45; i++) g.updateTraffic(1 / 60);
  assert.equal(car.speed, 0);
  [g.state.x, g.state.z] = door();
  g.toggleVehicle();
  assert.equal(g.state.onFoot, false);
  assert.ok(!g.eastTraffic.includes(car));
  const color = g.state.vehicleColor;
  g.toggleVehicle();
  assert.ok(g.state.onFoot);
  assert.ok(g.parkedCars.some((p) => p.color === color));
});

test("Neonhain: Flughafen-Rundkurs spiegelt fünf erreichbare Tore und prüft Durchflug", () => {
  const g = runGameSandbox();
  const [west, east] = g.AIRPORT_PLANES.map(g.airportTrialCourse);
  assert.equal(west.length, 5);
  assert.equal(east.length, 5);
  for (const [i, ring] of west.entries()) {
    assert.equal(ring.x + east[i].x, g.PLANE_RUNWAY.x * 2);
    assert.equal(ring.z, east[i].z);
    assert.ok(ring.x >= 534 && ring.x <= 1200 && Math.abs(ring.z) <= 161);
    const a = { x: ring.x - ring.nx * 3, z: ring.z - ring.nz * 3, height: ring.y };
    const b = { x: ring.x + ring.nx * 3, z: ring.z + ring.nz * 3, height: ring.y };
    assert.ok(g.trialRingCrossed(a, b, ring));
    assert.equal(g.trialRingCrossed(b, a, ring), false);
    assert.equal(g.trialRingCrossed({ ...a, height: 100 }, { ...b, height: 100 }, ring), false);
    assert.equal(g.trialRingCrossed(a, a, ring), false);
  }
});

test("Neonhain: Rundkurs ist optional und zählt die Bestzeit erst nach abgeschlossener Landung", () => {
  const g = runGameSandbox();
  Object.assign(g.state, { x: 0, z: 0, phase: "running", onFoot: true });
  assert.equal(g.startAirportTrial(), false, "start requires a visible parked aircraft nearby");
  for (const pad of g.AIRPORT_PLANES) {
    Object.assign(g.state, { x: pad.x + 3.65, z: pad.z - 5.3, onFoot: true });
    assert.equal(g.startAirportTrial(), true);
    const f = g.getAirFlight()!;
    const challenge = f.trial!;
    for (let i = 0; i < 1300 && f.stage !== "free"; i++) g.updateEastFlight(1 / 60);
    assert.equal(f.stage, "free");
    assert.ok(challenge.elapsed < 0.1);
    assert.equal(g.useCityPlace(), false, "no early finish before the gates");
    g.state.phase = "paused";
    const beforePause = challenge.elapsed;
    g.updateEastFlight(0.05);
    assert.equal(challenge.elapsed, beforePause);
    g.state.phase = "running";

    for (let i = 0; i < 5200 && challenge.next < challenge.course.length; i++) {
      const ring = challenge.course[challenge.next];
      const aim = Math.atan2(ring.x - f.x, ring.z - f.z);
      let delta = aim - f.heading;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      g.state.analogSteer = Math.max(-1, Math.min(1, delta * 4));
      g.state.input.brake = true;
      g.updateEastFlight(1 / 60);
    }
    assert.equal(challenge.next, 5);
    for (
      let i = 0;
      i < 2200 && (Math.abs(f.x - g.PLANE_RUNWAY.x) > 85 || Math.abs(f.z - 129) > 35);
      i++
    ) {
      const aim = Math.atan2(g.PLANE_RUNWAY.x - f.x, 129 - f.z);
      const delta = Math.atan2(Math.sin(aim - f.heading), Math.cos(aim - f.heading));
      g.state.analogSteer = Math.max(-1, Math.min(1, delta * 4));
      g.updateEastFlight(1 / 60);
    }
    const beforeBest = g.getAirportTrialBest();
    assert.equal(g.useCityPlace(), true);
    assert.equal(f.stage, "landing");
    assert.equal(g.getAirportTrialBest(), beforeBest, "landing must actually finish");
    for (let i = 0; i < 1300 && g.getAirFlight(); i++) g.updateEastFlight(1 / 60);
    assert.equal(g.getAirFlight(), null);
    assert.ok(g.getAirportTrialBest()! > 0 && g.getAirportTrialBest()! < 90);
    assert.ok(beforeBest === null || g.getAirportTrialBest()! <= beforeBest);
    assert.equal(g.getAirportDelivery(), "unstarted", "heli mission remains independent");
    assert.equal(g.useCityPlace(), true);
    assert.equal(
      g.getAirFlight()?.trial,
      undefined,
      "normal runway action still starts free-flight",
    );
    g.recoverPlayer();
  }
});

test("Neonhain: Rundkurs nach Zeitablauf nicht werten und sicher im Freiflug bleiben", () => {
  const g = runGameSandbox();
  const pad = g.AIRPORT_PLANES[0];
  Object.assign(g.state, { x: pad.x + 3.65, z: pad.z - 5.3, onFoot: true, phase: "running" });
  assert.equal(g.startAirportTrial(), true);
  const f = g.getAirFlight()!;
  for (let i = 0; i < 1300 && f.stage !== "free"; i++) g.updateEastFlight(1 / 60);
  f.trial!.elapsed = 89.98;
  g.updateEastFlight(0.05);
  assert.equal(f.trial, null);
  assert.equal(f.stage, "free");
  assert.equal(g.getAirportTrialBest(), null);
  assert.equal(g.state.onFoot, true);
  g.recoverPlayer();
  assert.equal(g.getAirFlight(), null);
  assert.equal(g.getAirportTrialBest(), null);
});

test("Neonhain: Arcade-Flughöhe reagiert begrenzt nur im Freiflug", () => {
  const g = runGameSandbox();
  const pad = g.AIRPORT_PLANES[0];
  Object.assign(g.state, { x: pad.x + 3.65, z: pad.z - 5.3, onFoot: true, phase: "running" });
  assert.equal(g.useCityPlace(), true);
  const f = g.getAirFlight()!;
  for (let i = 0; i < 1300 && f.stage !== "free"; i++) g.stepPlaneFlight(f, 0, 0, 1 / 60, 1);
  assert.equal(f.height, 53, "automatischer Start bleibt unverändert");
  g.stepPlaneFlight(f, 0, 0, 0.05, 1);
  assert.ok(f.height > 53);
  const level = f.height;
  g.stepPlaneFlight(f, 0, 0, 0.05);
  assert.equal(f.height, level);
  for (let i = 0; i < 250; i++) g.stepPlaneFlight(f, 0, 0, 0.05, 1);
  assert.equal(f.height, 124);
  for (let i = 0; i < 250; i++) g.stepPlaneFlight(f, 0, 0, 0.05, -1);
  assert.equal(f.height, 46);
  g.recoverPlayer();
  Object.assign(g.state, { x: pad.x + 3.65, z: pad.z - 5.3, onFoot: true, phase: "running" });
  assert.equal(g.startAirportTrial(), true);
  const trial = g.getAirFlight()!;
  for (let i = 0; i < 1300 && trial.stage !== "free"; i++)
    g.stepPlaneFlight(trial, 0, 0, 1 / 60, 1);
  for (let i = 0; i < 250; i++) g.stepPlaneFlight(trial, 0, 0, 0.05, i % 2 ? 1 : -1);
  assert.equal(trial.height, 53, "Eingaben ändern im Zeitflug keine Höhe");
});

test("Neonhain: Heli sinkt und steigt im Freiflug getrennt vom Fahrhebel", () => {
  const g = runGameSandbox();
  Object.assign(g.state, { ...g.AIRPORT_HELIPAD, onFoot: true, phase: "running" });
  assert.equal(g.useCityPlace(), true);
  const f = g.getAirFlight()!;
  for (let i = 0; i < 250 && f.stage !== "free"; i++) g.updateEastFlight(1 / 60);
  assert.equal(f.height, 33);
  for (let i = 0; i < 250; i++) g.stepArcadeFlight(f, 0, 0, 0.05, -1);
  assert.equal(f.height, 24);
  g.stepArcadeFlight(f, -1, 0, 0.05);
  assert.equal(f.height, 24);
  for (let i = 0; i < 250; i++) g.stepArcadeFlight(f, 0, 0, 0.05, 1);
  assert.equal(f.height, 56);
  Object.assign(f, { ...g.AIRPORT_HELIPAD, speed: 0 });
  assert.equal(g.requestArcadeLanding(f), true);
  for (let i = 0; i < 350 && f.stage !== "parked"; i++) g.stepArcadeFlight(f, 0, 0, 0.05, 1);
  assert.equal(f.height, 0, "Landehilfe setzt auch aus größerer Höhe auf");
});

test("Neonhain: Zielsuche findet vorhandene Orte beider Inseln mit Akzent oder Tippfehler", () => {
  const g = runGameSandbox();
  assert.ok(g.destinationCatalog().length >= 20);
  assert.ok(g.findDestinations("").some((place) => place.id === "airport"));
  assert.ok(g.findDestinations("").some((place) => place.id === "cafe"));
  assert.ok(
    g.destinationCatalog().every((place) => Number.isFinite(place.x) && Number.isFinite(place.z)),
  );
  assert.match(g.findDestinations("kupfercafe")[0].name, /Kupfercafé/);
  assert.match(g.findDestinations("flugahfen")[0]?.name ?? "", /Flughafen/);
  assert.match(
    g.findDestinations("wellensatdt kleidung")[0]?.name ?? "",
    /Klamottenladen.*Wellenstadt/,
  );
  assert.match(g.findDestinations("sonnenfeld essen")[0]?.name ?? "", /Restaurant.*Sonnenfeld/);
  assert.equal(g.findDestinations("qqqxxx").length, 0);
});

test("Neonhain: persönlicher Wegpunkt nutzt Straße und Brücke ohne Missionswechsel", () => {
  const g = runGameSandbox();
  const marker = g.state.marker;
  const from = { x: 0, z: 50 };
  const cafe = g.findDestinations("kupfercafe")[0];
  const airport = g.findDestinations("flughafen vorfeld")[0];
  const cafeRoute = g.routeToPersonalDestination(from, cafe);
  assert.equal(cafeRoute.at(-1), cafe);
  assert.ok(cafeRoute.every(({ x }) => x <= 207));
  const cross = g.routeToPersonalDestination(from, airport);
  assert.equal(cross.at(-1), airport);
  assert.ok(cross.some((point) => point.x === 245 && Math.abs(point.z) <= 4));
  assert.ok(cross.some((point) => point.x === 995 && Math.abs(point.z) <= 4));
  const reverse = g.routeToPersonalDestination(airport, cafe);
  assert.equal(reverse.at(-1), cafe);
  assert.ok(reverse.some((point) => point.x === 245 && Math.abs(point.z) <= 4));
  g.setPersonalDestination(airport);
  assert.equal(g.getPersonalDestination(), airport);
  assert.equal(g.state.marker, marker);
  g.setPersonalDestination(null);
  assert.equal(g.getPersonalDestination(), null);
  assert.equal(g.state.marker, marker);
});

test("Neonhain: Küstenpiste und Dünenpiste sind anfliegbar, begehbar und erlauben Rückflug", () => {
  const g = runGameSandbox();
  const plane = g.AIRPORT_PLANES[0];
  const advanceUntil = (condition: () => boolean) => {
    for (let i = 0; i < 2400 && !condition(); i++) g.updateEastFlight(1 / 60);
    assert.ok(condition(), "Zeitlimit für Rollen/Start/Landung");
  };
  const pilotTo = (x: number, z: number) => {
    const f = g.getAirFlight()!;
    for (let i = 0; i < 5600 && Math.hypot(f.x - x, f.z - z) > 10; i++) {
      const error = Math.atan2(x - f.x, z - f.z) - f.heading;
      const wrapped = Math.atan2(Math.sin(error), Math.cos(error));
      g.state.analogSteer = Math.max(-1, Math.min(1, wrapped * 4));
      g.state.input.brake = true;
      g.updateEastFlight(1 / 60);
    }
    assert.ok(Math.hypot(f.x - x, f.z - z) <= 10, "Piste wurde über echtes Flugmodell erreicht");
  };
  assert.equal(g.REGIONAL_STRIPS.length, 2);
  for (const [index, strip] of g.REGIONAL_STRIPS.entries()) {
    Object.assign(g.state, { x: plane.x + 3.65, z: plane.z - 5.3, onFoot: true, phase: "running" });
    assert.equal(g.useCityPlace(), true);
    advanceUntil(() => g.getAirFlight()?.stage === "free");
    for (let i = 0; i <= index; i++) assert.equal(g.cyclePlaneDestination(), true);
    assert.equal(g.airportDestination().name, strip.name);
    assert.equal(g.useCityPlace(), true);
    assert.equal(g.getAirFlight()?.stage, "free", "Landehilfe nicht am falschen Flughafen starten");
    pilotTo(strip.x, strip.z - Math.sign(strip.z) * 7);
    assert.equal(g.useCityPlace(), true);
    assert.equal(g.getAirFlight()?.stage, "landing");
    advanceUntil(() => !g.getAirFlight());
    assert.equal(g.parkedPlanePose(plane), strip.pad);
    assert.equal(g.walkCanStand(g.state.x, g.state.z), true);
    assert.ok(g.walkCanStand(strip.service.x, strip.service.z));
    assert.equal(g.nearestCityPlace(strip.service.x, strip.service.z)?.kind, "fuel");
    const walkPosition = { x: g.state.x, z: g.state.z, onFoot: true };
    Object.assign(g.state, {
      x: strip.service.x,
      z: strip.service.z,
      onFoot: false,
      speed: 0,
      fuel: 20,
    });
    assert.equal(g.useCityPlace(), true);
    assert.equal(g.updateFuelService(1.65), true);
    assert.equal(g.state.fuel, 100, "Tankstelle ist keine Attrappe");
    Object.assign(g.state, walkPosition);
    assert.ok(g.findDestinations(strip.name).some((place) => place.id === strip.id));
    assert.equal(g.startAirportTrial(), false, "Rundkurs startet nicht am regionalen Flugplatz");
    assert.equal(g.regionalStripAvailable(strip, g.AIRPORT_PLANES[1]), false);
    assert.equal(g.useCityPlace(), true);
    advanceUntil(() => g.getAirFlight()?.stage === "free");
    assert.equal(g.airportDestination().name, g.PLANE_RUNWAY.name);
    pilotTo(g.PLANE_RUNWAY.x, g.PLANE_RUNWAY.z);
    assert.equal(g.useCityPlace(), true);
    assert.equal(g.getAirFlight()?.stage, "landing");
    advanceUntil(() => !g.getAirFlight());
    assert.equal(g.parkedPlanePose(plane), plane);
  }
  assert.equal(g.getAirportDelivery(), "unstarted", "Heli-Mission ist unabhängig");
});

test("Neonhain: Flughafen-Rundkurs lässt sein Flugziel nicht wechseln", () => {
  const g = runGameSandbox();
  const plane = g.AIRPORT_PLANES[0];
  Object.assign(g.state, { x: plane.x + 3.65, z: plane.z - 5.3, onFoot: true, phase: "running" });
  assert.equal(g.startAirportTrial(), true);
  const flight = g.getAirFlight()!;
  for (let i = 0; i < 1300 && flight.stage !== "free"; i++) g.updateEastFlight(1 / 60);
  assert.equal(g.cyclePlaneDestination(), false);
  assert.equal(g.airportDestination().name, "Ring 1/5");
  flight.trial!.next = flight.trial!.course.length;
  assert.equal(g.airportDestination().name, g.PLANE_RUNWAY.name);
});

test("Neonhain: Missionsjournal unterbricht sicher und nimmt beim nächsten Signal wieder auf", () => {
  const g = runGameSandbox();
  assert.equal(g.startQuayTour(), true);
  const a = g.QUAY_WALK_STOPS[0];
  Object.assign(g.state, { x: a.x, z: a.z, onFoot: true, score: 82, phase: "running" });
  assert.equal(g.updateQuayTour(), true);
  const marker = g.state.marker;
  Object.assign(g.state, { phase: "paused" });
  assert.equal(g.suspendQuayTour(), true);
  assert.equal(g.state.quayTour.active, false);
  assert.equal(g.state.quayTour.suspended, true);
  assert.equal(g.quayTourTarget(), null);
  assert.equal(g.state.phase, "paused");
  assert.deepEqual([g.state.x, g.state.z, g.state.score, g.state.onFoot], [a.x, a.z, 82, true]);
  assert.equal(g.state.marker, marker);
  assert.equal(g.suspendQuayTour(), false);
  assert.equal(g.startQuayTour(), true);
  assert.equal(g.state.phase, "running");
  assert.equal(g.state.quayTour.suspended, false);
  assert.equal(g.state.quayTour.stop, 1);
  assert.equal(g.quayTourTarget(), g.QUAY_WALK_STOPS[1]);
  assert.deepEqual([g.state.x, g.state.z, g.state.score, g.state.onFoot], [a.x, a.z, 82, true]);
  for (const point of g.QUAY_WALK_STOPS.slice(1)) {
    Object.assign(g.state, { x: point.x, z: point.z });
    assert.equal(g.updateQuayTour(), true);
  }
  assert.equal(g.state.quayTour.stop, 3);
  assert.equal(g.state.quayTour.active, false);
  assert.equal(g.state.quayFerryComplete, false);
});

test("Neonhain: optionale Hafenfähre zählt nur nach einer vollständigen Runde", () => {
  const g = runGameSandbox();
  Object.assign(g.state, { ...g.CRUISE_DOCK, onFoot: true, phase: "running" });
  assert.equal(g.useHarborCruise(), true);
  assert.equal(g.useHarborCruise(), true);
  assert.equal(g.state.quayFerryComplete, false);
  Object.assign(g.state, { ...g.CRUISE_DOCK });
  assert.equal(g.useHarborCruise(), true);
  assert.equal(g.updateHarborCruise(g.CRUISE_SECONDS), true);
  assert.equal(g.state.quayFerryComplete, true);
  assert.equal(g.state.quayTour.stop, 0, "Fähre ersetzt keine Pflichtetappe");
});

test("Neonhain: Fahrzeugfinder markiert ein reales Auto identitätsgebunden und berührt keine Mission", () => {
  const g = runGameSandbox();
  const marker = g.state.marker;
  const destination = g.findDestinations("kupfercafe")[0];
  g.setPersonalDestination(destination);
  assert.equal(g.markLastFinderVehicle(), false, "Vorschau erzeugt keinen Parkplatz");
  Object.assign(g.state, { x: 0, z: 0, onFoot: false, phase: "running", speed: 0, heading: 0 });
  g.activateVehicle("porsche911");
  const originalId = g.getActiveVehicleIdentity();
  g.toggleVehicle();
  const porsche = g.lastFinderVehicle()!;
  assert.equal(porsche.vehicleIdentity, originalId);
  assert.equal(porsche.model, "porsche911");
  assert.ok(g.vehicleFinderMatches("auto", porsche));
  assert.ok(g.vehicleFinderMatches("porshce", porsche));
  assert.equal(g.vehicleFinderMatches("flughafen", porsche), false);
  assert.equal(g.markLastFinderVehicle(), true);
  assert.equal(g.trackedFinderVehicle(), porsche);
  porsche.z += 2.5;
  assert.equal(g.trackedFinderVehicle()?.z, 2.5, "genauer neuer Standort");
  g.drawMinimap();
  assert.equal(g.state.marker, marker);
  assert.equal(g.getPersonalDestination(), destination);
  Object.assign(g.state, { ...porsche, onFoot: true });
  g.toggleVehicle(porsche);
  assert.equal(g.state.onFoot, false);
  assert.equal(g.trackedFinderVehicle(), null, "eingestiegen: kein alter Marker");
  assert.equal(g.getActiveVehicleIdentity(), originalId);
  Object.assign(g.state, { x: 0, z: -30, speed: 0 });
  g.toggleVehicle();
  assert.equal(g.lastFinderVehicle()?.vehicleIdentity, originalId);
  assert.equal(g.lastFinderVehicle()?.z, -30);
  assert.equal(g.trackedFinderVehicle(), null, "erneutes Abstellen markiert nicht ungefragt");
  assert.equal(g.markLastFinderVehicle(), true);
  g.initParkedCars();
  assert.equal(g.trackedFinderVehicle(), null, "fehlender Wagen entfernt Markierung");
  assert.equal(g.getPersonalDestination(), destination);
  assert.equal(g.state.marker, marker);
});

test("Neonhain: ein anderes Fahrzeug entfernt weder Markierung noch ersetzt es dieselbe Identität", () => {
  const g = runGameSandbox();
  Object.assign(g.state, { x: 0, z: 0, onFoot: false, phase: "running", speed: 0 });
  g.toggleVehicle();
  const first = g.lastFinderVehicle()!;
  assert.equal(g.markLastFinderVehicle(), true);
  const other = g.parkedCars.find((car) => car !== first)!;
  g.toggleVehicle(other);
  assert.equal(g.state.onFoot, false);
  assert.notEqual(g.getActiveVehicleIdentity(), first.vehicleIdentity);
  assert.equal(g.trackedFinderVehicle(), first);
  Object.assign(g.state, { x: 0, z: -30, speed: 0 });
  g.toggleVehicle();
  const second = g.lastFinderVehicle()!;
  assert.notEqual(second.vehicleIdentity, first.vehicleIdentity);
  assert.equal(g.trackedFinderVehicle(), first);
  assert.equal(g.markLastFinderVehicle(), true);
  assert.equal(g.trackedFinderVehicle(), second);
  g.clearFinderVehicle();
  assert.equal(g.trackedFinderVehicle(), null);
});

test("Neonhain: Kartenebenen reduzieren POIs, aktuelle Position und Mission bleiben unabhängig", () => {
  const mapDraw = { labels: [] as string[], position: [] as number[] };
  const g = runGameSandbox(mapDraw);
  assert.equal(g.worldLayerPoints("transit").length, 1, "nur tatsächlich spielbare Hafenfähre");
  assert.equal(g.worldLayerPoints("transit")[0], g.CRUISE_DOCK);
  assert.ok(g.worldLayerPoints("activities").length >= 5);
  assert.ok(g.worldLayerPoints("walkable").length > 8);
  assert.equal(g.setMapLayerVisibility("bad", false), false);
  g.drawMinimap(true);
  assert.ok(
    mapDraw.labels.includes("F") && mapDraw.labels.includes("★") && mapDraw.labels.includes("D"),
  );
  for (const [layer, glyph] of [
    ["transit", "F"],
    ["activities", "★"],
    ["walkable", "D"],
  ]) {
    assert.equal(g.setMapLayerVisibility(layer, false), true);
    mapDraw.labels.length = 0;
    g.drawMinimap(true);
    assert.ok(!mapDraw.labels.includes(glyph));
  }
  g.drawMinimap(false);
  assert.deepEqual(mapDraw.position, [132, 132]);
  assert.ok(mapDraw.labels.includes("N"));
});

test("Neonhain: eigene Kartenpunkte ausblenden löscht weder Wegpunkt noch Fahrzeugfinder", () => {
  const mapDraw = { labels: [] as string[] };
  const g = runGameSandbox(mapDraw);
  const marker = g.state.marker;
  const personal = g.findDestinations("kupfercafe")[0];
  Object.assign(g.state, { x: 0, z: 0, onFoot: false, phase: "running", speed: 0, heading: 0 });
  g.setPersonalDestination(personal);
  g.toggleVehicle();
  assert.ok(g.markLastFinderVehicle());
  const car = g.trackedFinderVehicle();
  g.drawMinimap(false);
  assert.ok(mapDraw.labels.includes("A"));
  g.setMapLayerVisibility("own", false);
  mapDraw.labels.length = 0;
  g.drawMinimap(true);
  g.drawMinimap(false);
  assert.ok(!mapDraw.labels.includes("A"));
  assert.equal(g.trackedFinderVehicle(), car);
  assert.equal(g.getPersonalDestination(), personal);
  assert.equal(g.state.marker, marker);
  g.setMapLayerVisibility("own", true);
  g.drawMinimap(false);
  assert.ok(mapDraw.labels.includes("A"));
});

test("Neonhain: local sunlight follows the clock into the east and reuses a stable map", () => {
  const { shadowView, sunDirectionAt } = runGameSandbox();
  const morning = sunDirectionAt(0.35);
  const a = shadowView(null, 0, 0, morning);
  assert.ok(a.dx < 0 && a.dz > 0);
  assert.equal(shadowView(a, 8, 7, sunDirectionAt(0.3501)), a);
  const east = shadowView(a, 895, 61, morning);
  assert.ok(Math.abs(east.x - 895) <= 12 && Math.abs(east.z - 61) <= 12);
  assert.ok(shadowView(east, 895, 61, sunDirectionAt(0.68)).dx > 0);
  assert.ok(Math.abs(shadowView(null, 0, 0, sunDirectionAt(0.25)).dx) < 3);
});

test("Neonhain: clipping retains partial blocks and handles the mirrored skyline independently", () => {
  const { blockVisible, blockBounds, VERTEX_FLOATS } = runGameSandbox();
  const point = (x: number, y: number, z: number) => [x, y, z, ...Array(VERTEX_FLOATS - 3).fill(0)];
  const bounds = blockBounds([...point(-8, 1.2, -1), ...point(0, 8, 1)]);
  const clip = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -1, 0, 1];
  assert.ok(blockVisible(bounds, clip));
  assert.ok(!blockVisible(bounds, clip, true));
  clip[13] = 1;
  assert.ok(blockVisible(bounds, clip, true));
  assert.ok(!blockVisible(bounds, clip));
  clip[12] = -2;
  assert.ok(!blockVisible(bounds, clip, true));
});

test("Neonhain: chase view leaves space in portrait and opens to the wide frame at speed", () => {
  const { chaseFraming } = runGameSandbox();
  const start = chaseFraming(0, 1.8);
  assert.ok(start.distance > 6 && start.distance < chaseFraming(0, 0.5).distance);
  let prev = start;
  for (let i = 1; i <= 55; i++) {
    const next = chaseFraming(i, 1.8);
    assert.ok(next.distance >= prev.distance && next.height >= prev.height);
    assert.equal(next.distance, chaseFraming(-i, 1.8).distance);
    prev = next;
  }
  assert.equal(prev.distance, 11.6 + 5.1);
});

test("Neonhain: shared crossing meshes keep planting and low hardware outside the carriageway", () => {
  const { crossingKit, crossingBlocks, VERTEX_FLOATS: stride } = runGameSandbox();
  const blocks = crossingBlocks();
  assert.equal(blocks.length, 58);
  assert.equal(new Set(blocks.map((b) => b.mesh)).size, 4);
  const cafe = blocks.find((b) => b.x === 0 && b.z === 50);
  assert.ok(cafe && cafe.bounds.hi[0] < 10, "no extra palm in front of the café doors");
  for (let i = 0; i < 4; i++) {
    const a = crossingKit(i);
    assert.ok(a.every(Number.isFinite));
    assert.equal(a.length % (3 * stride), 0);
    assert.ok(a.length / stride < 22000);
    let leaves = 0;
    for (let k = 0; k < a.length; k += stride) {
      if (a[k + 9] === 34) leaves++;
      if (a[k + 1] < 2.1)
        assert.ok(Math.abs(a[k]) >= 7 && Math.abs(a[k + 2]) >= 7, "low mesh in driving lane");
    }
    assert.equal(leaves > 0, i !== 3);
  }
});

test("Neonhain: displays face the street and residential fittings keep the existing footprint", () => {
  const { shopFront, rowHouse, VERTEX_FLOATS: stride } = runGameSandbox();
  for (const sign of [-1, 1]) {
    for (const side of [true, false]) {
      const a: number[] = [];
      shopFront(a, 0, 0, 7.8, sign, 2, side);
      let panes = 0;
      for (let k = 0; k < a.length; k += stride) {
        if (a[k + 9] !== 33) continue;
        panes++;
        assert.ok(sign * a[k + (side ? 0 : 2)] > 0);
        assert.equal(a[k + (side ? 3 : 5)], sign);
        assert.ok([0, 1].includes(a[k + 6]) && [0, 1].includes(a[k + 7]));
      }
      assert.equal(panes, 12);
    }
  }
  const building: number[] = [],
    colliders: unknown[] = [];
  rowHouse(building, colliders, 0, 0, "#cfbda9", "#555354", "#70948a");
  assert.ok(building.every(Number.isFinite));
  assert.equal(colliders.length, 1);
  assert.deepEqual({ ...(colliders[0] as object) }, { x0: -5.2, x1: 5.2, z0: -4.7, z1: 4.7 });
  const materials = new Set(building.filter((_, k) => k % stride === 9));
  for (const id of [12, 20, 30, 31]) assert.ok(materials.has(id));
});

test("Neonhain: the raised GT wing spans the engine deck and stays below the roof", () => {
  const { buildCar, VERTEX_FLOATS: stride } = runGameSandbox();
  const a = buildCar("#e8735a", "comet", false);
  const ends = new Set<number>();
  for (let k = 0; k < a.length; k += stride) {
    if (a[k + 2] < -1.74 && a[k + 1] > 1.065 && Math.abs(a[k]) > 0.9) {
      assert.ok(a[k + 1] < 1.24);
      ends.add(Math.sign(a[k]));
    }
  }
  assert.deepEqual([...ends].sort(), [-1, 1]);
});

test("Neonhain: Wegpunktliste behält drei benannte Stationen und ändert die aktive nur bewusst", () => {
  const g = runGameSandbox();
  const marker = g.state.marker;
  const [a, b, c, d] = ["kupfercafe", "flughafen vorfeld", "sonnenfeld", "signalpier"].map(
    (query) => g.findDestinations(query)[0],
  );
  for (const point of [a, b, c]) assert.equal(g.addPersonalWaypoint(point), true);
  assert.equal(g.addPersonalWaypoint(d), false, "vierter Wegpunkt ersetzt keinen");
  assert.equal(g.addPersonalWaypoint(a), false);
  assert.equal(g.getPersonalDestination(), a);
  assert.equal(g.renamePersonalWaypoint(0, "Café mit Freunden"), true);
  assert.equal(g.personalStops[0].name, "Café mit Freunden");
  g.setMapLayerVisibility("own", false);
  g.drawMinimap(true);
  assert.equal(g.personalStops.length, 3);
  assert.equal(g.getPersonalDestination(), a);
  g.setMapLayerVisibility("own", true);
  assert.equal(g.movePersonalWaypoint(2, -1), true);
  assert.equal(g.getPersonalDestination(), a);
  assert.equal(g.movePersonalWaypoint(1, -1), true);
  assert.equal(g.getPersonalDestination(), c);
  assert.equal(g.movePersonalWaypoint(0, -1), false);
  assert.equal(g.removePersonalWaypoint(0), true);
  assert.equal(g.getPersonalDestination(), a);
  assert.equal(g.personalStops[0].name, "Café mit Freunden");
  assert.equal(g.removePersonalWaypoint(1), true);
  assert.equal(g.getPersonalDestination(), a);
  assert.equal(g.state.marker, marker);
  assert.equal(g.removePersonalWaypoint(0), true);
  assert.equal(g.getPersonalDestination(), null);
});

test("Neonhain: Kartenstile bewahren Linienmuster und bestehende Ziele", () => {
  const g = runGameSandbox();
  const marker = g.state.marker;
  const place = g.findDestinations("kupfercafe")[0];
  assert.ok(g.addPersonalWaypoint(place));
  for (const style of ["mono", "contrast", "color"]) {
    assert.equal(g.setMapStyle(style), true);
    for (const high of [false, true]) {
      const mission = g.mapRouteInk(false, high);
      const own = g.mapRouteInk(true, high);
      assert.equal(mission.dashes.length, 0);
      assert.equal(own.dashes.join(","), "6,8");
      assert.ok(mission.edgeWidth > mission.width && own.edgeWidth > own.width);
      assert.notEqual(mission.edge, mission.color);
    }
    g.drawMinimap(false);
    g.drawMinimap(true);
    assert.equal(g.state.marker, marker);
    assert.equal(g.getPersonalDestination(), place);
  }
  assert.equal(g.setMapStyle("invalid"), false);
});

test("Neonhain: kurz, schnell und landschaftlich nutzen drei echte Straßenwege", () => {
  const g = runGameSandbox();
  const from = { x: -150, z: 100 },
    to = { x: 150, z: 100 };
  const path = (style: "short" | "fast" | "scenic") =>
    g.routeToPersonalDestination(from, to, style);
  const variants = [path("short"), path("fast"), path("scenic")];
  const distance = (route: (typeof variants)[number]) =>
    route
      .slice(1)
      .reduce((sum, point, i) => sum + Math.hypot(point.x - route[i].x, point.z - route[i].z), 0);
  assert.equal(new Set(variants.map((route) => JSON.stringify(route))).size, 3);
  assert.ok(distance(variants[0]) < distance(variants[1]));
  assert.ok(distance(variants[0]) < distance(variants[2]));
  assert.ok(variants[1].some((point) => point.z === 0));
  assert.ok(variants[2].some((point) => point.z === 50));
  for (const route of variants) {
    assert.equal(route.at(0), from);
    assert.equal(route.at(-1), to);
    for (let i = 1; i < route.length; i++) {
      const [a, b] = [route[i - 1], route[i]];
      assert.ok(a.x === b.x || a.z === b.z, "keine Abkürzung quer durch einen Block");
      assert.ok(g.roadCenters.includes(b.x) && g.roadCenters.includes(b.z));
    }
  }
  const mission = g.state.marker;
  const station = g.findDestinations("kupfercafe")[0];
  assert.ok(g.addPersonalWaypoint(station));
  assert.equal(g.setPersonalRouteProfile("scenic"), true);
  assert.equal(g.setPersonalRouteProfile("offroad"), false);
  assert.equal(g.getPersonalDestination(), station);
  assert.equal(g.state.marker, mission);
});

test("Neonhain: der kompakte Handy-HUD lässt Warnung, Kartenzugriff und große Touch-Flächen stehen", () => {
  const section = html.slice(html.indexOf("/* Portrait controls leave the driving view open."));
  assert.match(section, /orientation: portrait/);
  assert.match(section, /:not\(:has\(\.damaged\)\)/);
  assert.match(
    section,
    /grid-template-areas: "district district clock" "canvas canvas canvas" "overview layers search"/,
  );
  assert.match(section, /min-width: 44px;\s*min-height: 44px;/);
});

test("Neonhain: Stadtfahrzeuge, A1 und die Oststädte fahren in ihrer rechten Spur", () => {
  const g = runGameSandbox();
  const cardinal = [
    [0, -3.5, 0],
    [Math.PI / 2, 0, 3.5],
    [Math.PI, 3.5, 0],
    [-Math.PI / 2, 0, -3.5],
  ];
  for (const [heading, x, z] of cardinal) {
    const point = g.lanePoint(0, 0, heading);
    assert.ok(Math.abs(point.x - x) < 1e-8 && Math.abs(point.z - z) < 1e-8);
  }
  g.initTraffic();
  const axis = (v: number) =>
    g.roadCenters.reduce((best, c) => (Math.abs(c - v) < Math.abs(best - v) ? c : best));
  for (const npc of g.trafficCars) {
    const east = Math.sin(npc.heading),
      south = Math.cos(npc.heading);
    const offset =
      Math.abs(east) > 0.9 ? east * (npc.z - axis(npc.z)) : -south * (npc.x - axis(npc.x));
    assert.ok(Math.abs(offset - 3.5) < 1e-8);
  }
  for (const [i, loop] of g.EAST_ROAD_LOOPS.slice(0, 4).entries()) {
    let count = 0;
    for (let d = 0; d < loop.length; d += 2) {
      const pose = g.eastRoadPose(loop, d);
      const east = Math.sin(pose.heading);
      if (
        Math.abs(east) < 0.999 ||
        (i < 2 ? pose.x < 270 || pose.x > 1180 : pose.x < 603 || pose.x > 716)
      )
        continue;
      const center = i < 2 ? 0 : i === 2 ? (pose.z < -85 ? -111 : -63) : pose.z > 85 ? 111 : 63;
      assert.ok(east * (pose.z - center) > 0, "Verkehr auf rechter Straßenseite");
      count++;
    }
    assert.ok(count > 10, "beide Fahrtrichtungen auf geraden Abschnitten geprüft");
  }
  for (const z of [-8, 8]) {
    Object.assign(g.state, { x: 700, z, speed: 0 });
    g.resetCarOnRoad();
    assert.ok(
      Math.sin(g.state.heading) * g.state.z > 0,
      "Umsetzen richtet sich nach dem Rechtsverkehr",
    );
  }
});

test("Neonhain: Reparaturkits funktionieren ohne grüne Kartenmarker", () => {
  const section = html.slice(
    html.indexOf("function drawMinimap("),
    html.indexOf("// ---------- HUD ----------", html.indexOf("function drawMinimap(")),
  );
  assert.doesNotMatch(section, /repairKits/);
  assert.match(html, /drawMesh\(repairKitMesh/);
  const g = runGameSandbox();
  const kit = g.repairKits[0];
  Object.assign(g.state, { x: kit.x, z: kit.z, damage: 75 });
  g.collectRepairKits();
  assert.ok(g.state.damage < 75);
});

test("Neonhain: optionaler Fahrzeugfinder folgt echten Parkplätzen und nicht fahrenden Autos", () => {
  const g = runGameSandbox();
  const marker = g.state.marker;
  const station = g.findDestinations("kupfercafe")[0];
  g.setPersonalDestination(station);
  g.setFinderFollow(true);
  assert.equal(g.trackedFinderVehicle(), null);
  Object.assign(g.state, { x: 0, z: 0, onFoot: false, phase: "running", speed: 0 });
  g.toggleVehicle();
  const first = g.lastFinderVehicle();
  assert.ok(first);
  assert.equal(g.trackedFinderVehicle(), first);
  const other = g.parkedCars.find((car) => car !== first)!;
  g.toggleVehicle(other);
  assert.equal(g.trackedFinderVehicle(), first, "noch parkendes Auto, nicht das gerade gefahrene");
  Object.assign(g.state, { x: 0, z: -30, speed: 0 });
  g.toggleVehicle();
  const second = g.lastFinderVehicle();
  assert.ok(second);
  assert.notEqual(second.vehicleIdentity, first.vehicleIdentity);
  assert.equal(g.trackedFinderVehicle(), second);
  assert.equal(second.z, -30);
  g.toggleVehicle(second);
  assert.equal(g.trackedFinderVehicle(), null, "kein alter Pin auf einem benutzten Auto");
  Object.assign(g.state, { x: 0, z: -50, speed: 0 });
  g.toggleVehicle();
  assert.equal(g.trackedFinderVehicle()?.z, -50, "Option bleibt beim Wiedereinsteigen aktiv");
  g.clearFinderVehicle();
  assert.equal(g.trackedFinderVehicle(), null);
  assert.equal(g.state.marker, marker);
  assert.equal(g.getPersonalDestination(), station);
});

test("Neonhain: Bewegungsoptionen sind unabhängig und respektieren das Gerät", () => {
  const g = runGameSandbox();
  assert.equal(g.setMotionPreference("shake", true), true);
  assert.equal(g.shouldReduceMotion("shake", false), true);
  assert.equal(g.shouldReduceMotion("effects", false), false);
  assert.equal(g.shouldReduceMotion("transition", false), false);
  assert.equal(g.cameraShakeStrength(4, g.shouldReduceMotion("shake", false)), 0);
  assert.equal(g.setMotionPreference("transition", true), true);
  assert.equal(g.cameraPanAmount(1 / 60, true, true, g.shouldReduceMotion("transition", false)), 1);
  assert.ok(g.cameraPanAmount(1 / 60, true, false, true) < 1, "keine Sprünge bei normalem Folgen");
  assert.equal(g.setMotionPreference("effects", true), true);
  assert.equal(g.checkpointOpacity(0, true), g.checkpointOpacity(550, true));
  assert.equal(g.setMotionPreference("shake", false), true);
  assert.equal(g.shouldReduceMotion("shake", true), true);
  assert.equal(g.shouldReduceMotion("effects", false), true);
  assert.equal(g.setMotionPreference("unknown", true), false);
});

test("Neonhain: Tasten für Karte, Zielsuche und Optionen sind auf die Spielfläche begrenzt", () => {
  const { keyboardMenuAction } = runGameSandbox();
  assert.equal(keyboardMenuAction("K", true), "overview");
  assert.equal(keyboardMenuAction("m", true), "overview");
  assert.equal(keyboardMenuAction("z", true), "destination");
  assert.equal(keyboardMenuAction("b", true), "layers");
  assert.equal(keyboardMenuAction("o", true), "options");
  assert.equal(keyboardMenuAction("z", false), null);
  assert.equal(keyboardMenuAction("b", false), null);
  assert.equal(keyboardMenuAction("ArrowUp", true), null);
});

test("Neonhain: Tempo, Karte und Missionsanzeige lassen sich getrennt skalieren", () => {
  const g = runGameSandbox();
  assert.equal(g.applyHudSize("speed", "large"), true);
  assert.equal(g.hud.dataset.hudSpeed, "large");
  assert.equal(g.hud.dataset.hudMap, undefined);
  assert.equal(g.applyHudSize("map", "small"), true);
  assert.equal(g.applyHudSize("mission", "large"), true);
  assert.equal(g.hud.dataset.hudMap, "small");
  assert.equal(g.hud.dataset.hudMission, "large");
  assert.equal(g.applyHudSize("speed", "standard"), true);
  assert.equal(g.hud.dataset.hudSpeed, "standard");
  assert.equal(g.hud.dataset.hudMap, "small");
  assert.equal(g.applyHudSize("unknown", "large"), false);
  assert.equal(g.applyHudSize("map", "huge"), false);
  assert.equal(g.hud.dataset.hudMap, "small");
});

test("Neonhain: Controller-Tasten tauschen ohne doppelte Belegung", () => {
  const { remapGamepadButton, readStandardGamepad } = runGameSandbox() as unknown as {
    remapGamepadButton: (action: string, index: number) => boolean;
    readStandardGamepad: (pad: object) => Record<string, boolean>;
  };
  const makePad = (index: number) => ({
    mapping: "standard",
    axes: [],
    buttons: Array.from({ length: 16 }, (_, button) => ({ pressed: index === button })),
  });
  assert.equal(remapGamepadButton("pause", 3), true);
  assert.equal(readStandardGamepad(makePad(3)).pause, true);
  assert.equal(readStandardGamepad(makePad(3)).vehicle, false);
  assert.equal(readStandardGamepad(makePad(9)).vehicle, true);
  assert.equal(remapGamepadButton("unknown", 1), false);
  assert.equal(remapGamepadButton("pause", 6), false);
  assert.equal(remapGamepadButton("pause", 9), true);
  assert.equal(readStandardGamepad(makePad(3)).vehicle, true);
});

test("Neonhain: Einhand-Stick dosiert vor und zurück ohne Eingabe im Normalmodus", () => {
  const { oneHandThrottle } = runGameSandbox() as unknown as {
    oneHandThrottle: (layout: string, active: boolean, onFoot: boolean, y: number) => number;
  };
  assert.equal(oneHandThrottle("onehand", true, false, -0.5), 0.5);
  assert.equal(oneHandThrottle("onehand", true, false, 1.5), -1);
  assert.equal(oneHandThrottle("onehand", false, false, -1), 0);
  assert.equal(oneHandThrottle("onehand", true, true, -1), 0);
  assert.equal(oneHandThrottle("southpaw", true, false, -1), 0);
});

test("Neonhain: Hangar-Lackierung ändert nur Material und bleibt pro Flugzeug getrennt", () => {
  const {
    makeAirportTrial,
    rememberTrialGhost,
    storeTrialGhost,
    readTrialGhost,
    planePaint,
    planeLiveries,
    getPlaneMesh,
    buildApronPlane,
  } = runGameSandbox() as unknown as {
    planePaint: (id: string, key?: string) => { body: string; trim: string };
    planeLiveries: Map<string, string>;
    getPlaneMesh: (id: string) => object;
    buildApronPlane: (data: number[], x: number, z: number, id: string, livery?: string) => void;
  };
  assert.notEqual(planePaint("east").trim, planePaint("west").trim);
  assert.equal(planePaint("east", "__proto__").trim, planePaint("east").trim);
  const a: number[] = [];
  const b: number[] = [];
  buildApronPlane(a, 0, 0, "east");
  buildApronPlane(b, 0, 0, "east", "graphite");
  assert.ok(a.length > 1000);
  assert.equal(a.length, b.length);
  assert.notDeepEqual(a, b);
  for (let i = 0; i < a.length; i += 10) {
    assert.deepEqual(a.slice(i, i + 6), b.slice(i, i + 6));
    assert.equal(a[i + 9], b[i + 9]);
  }
  const east = getPlaneMesh("east");
  const west = getPlaneMesh("west");
  planeLiveries.set("east", "graphite");
  assert.notEqual(getPlaneMesh("east"), east);
  assert.equal(getPlaneMesh("west"), west);
  planeLiveries.set("east", "original");
  assert.equal(getPlaneMesh("east"), east);
});

test("Neonhain: Bestzeit-Geist verlangt alle Ringe und eine erfolgreiche Landung", () => {
  type Pose = { x: number; z: number; height: number; heading: number; stage: string };
  type Trial = { course: unknown[]; next: number; elapsed: number; lockedFinish: number | null };
  type Replay = { time: number };
  const {
    makeBasketRound,
    basketAimPoint,
    basketRoundEnded,
    basketThrow,
    makeAirportTrial,
    rememberTrialGhost,
    storeTrialGhost,
    readTrialGhost,
  } = runGameSandbox() as unknown as {
    makeAirportTrial: (pad: { x: number }) => Trial;
    rememberTrialGhost: (t: Trial, a: Pose, b: Pose, time: number) => void;
    storeTrialGhost: (
      records: Map<string, Replay>,
      id: string,
      t: Trial,
      landed: boolean,
    ) => boolean;
    readTrialGhost: (record: Replay, time: number) => Pose | null;
  };
  const a = { x: 20, z: 8, height: 66, heading: 3.13, stage: "free" };
  const b = { ...a, x: 40, heading: -3.13 };
  const trial = makeAirportTrial({ x: 916 });
  trial.elapsed = 0.25;
  rememberTrialGhost(trial, a, b, 0);
  trial.lockedFinish = 22;
  const records = new Map<string, Replay>();
  assert.equal(storeTrialGhost(records, "west", trial, true), false);
  trial.next = trial.course.length;
  assert.equal(storeTrialGhost(records, "west", trial, false), false);
  assert.equal(storeTrialGhost(records, "west", trial, true), true);
  const original = records.get("west")!;
  assert.equal(original.time, 22);
  assert.equal(records.has("east"), false);
  const midpoint = readTrialGhost(original, 0.0625)!;
  assert.equal(midpoint.x, 25);
  assert.ok(Math.abs(midpoint.heading) > 3);
  assert.equal(readTrialGhost(original, 22), null);
  trial.lockedFinish = 23;
  assert.equal(storeTrialGhost(records, "west", trial, true), false);
  assert.equal(records.get("west"), original);
  trial.lockedFinish = 21;
  assert.equal(storeTrialGhost(records, "west", trial, true), true);
  assert.equal(records.get("west")?.time, 21);
});

test("Neonhain: Straßenbasketball wertet fünf Würfe und einen getrennten Zeitsprint", () => {
  type R = { shots: number; hits: number };
  const { makeBasketRound, basketAimPoint, basketRoundEnded, basketThrow } =
    runGameSandbox() as unknown as {
      makeBasketRound: (mode: string, tick: number) => R;
      basketAimPoint: (round: R, tick: number) => number[];
      basketRoundEnded: (round: R, tick: number) => boolean;
      basketThrow: (round: R, aim: number[], tick: number) => boolean | null;
    };
  const a = makeBasketRound("five", 0);
  assert.equal(basketThrow(a, basketAimPoint(a, 0), 0), true);
  assert.equal(basketThrow(a, basketAimPoint(a, 0), 50), null);
  assert.equal(basketThrow(a, [99, 99], 500), false);
  for (const t of [1000, 1500, 2000]) assert.equal(basketThrow(a, basketAimPoint(a, t), t), true);
  assert.equal(basketRoundEnded(a, 2000), true);
  assert.equal(basketThrow(a, basketAimPoint(a, 3000), 3000), null);
  assert.equal(a.hits, 4);
  const sprint = makeBasketRound("time", 500);
  assert.notDeepEqual(basketAimPoint(sprint, 500), basketAimPoint(sprint, 1900));
  assert.equal(basketThrow(sprint, basketAimPoint(sprint, 20499), 20499), true);
  assert.equal(basketRoundEnded(sprint, 20500), true);
  assert.equal(basketThrow(sprint, basketAimPoint(sprint, 20500), 20500), null);
  assert.equal(sprint.hits, 1);
});

test("Neonhain: Minigolf wertet alle drei Bahnen und gültige Einlocher", () => {
  type R = { index: number; ball: number[]; shots: number; cards: number[]; end: boolean };
  const { makeGolfRound, golfStroke, nextGolfHole } = runGameSandbox() as unknown as {
    makeGolfRound: () => R;
    golfStroke: (round: R, aim: number[], power: number) => string | null;
    nextGolfHole: (round: R) => boolean;
  };
  const round = makeGolfRound();
  assert.equal(nextGolfHole(round), false);
  assert.equal(golfStroke(round, [20, 50], 70), null);
  assert.equal(golfStroke(round, [79, 50], 60), "cup");
  assert.equal(golfStroke(round, [79, 50], 60), null);
  assert.equal(nextGolfHole(round), true);
  assert.equal(golfStroke(round, [82, 30], 75), "wall");
  assert.equal(golfStroke(round, [0, 0], 90), "out");
  assert.equal(round.shots, 3);
  assert.ok(round.ball[0] < 46);
  assert.equal(golfStroke(round, [44, 75], 45), "stay");
  assert.equal(golfStroke(round, [82, 75], 38), "stay");
  assert.equal(golfStroke(round, [82, 30], 45), "cup");
  assert.equal(nextGolfHole(round), true);
  assert.equal(golfStroke(round, [18, 28], 44), "stay");
  assert.equal(golfStroke(round, [82, 28], 64), "stay");
  assert.equal(golfStroke(round, [82, 72], 44), "cup");
  assert.equal(nextGolfHole(round), false);
  assert.deepEqual(Array.from(round.cards), [1, 6, 3]);
  const capped = makeGolfRound();
  for (let i = 0; i < 4; i++) assert.equal(golfStroke(capped, [0, 50], 90), "out");
  assert.equal(capped.end, true);
  assert.deepEqual(Array.from(capped.cards), [8]);
});

test("Neonhain: Pier-Arcade wertet drei Signalfolgen und ist am Pier zu Fuß nutzbar", () => {
  type R = { mode: string; level: number; index: number; cleared: number; sequence: number[] };
  const { makePierSignals, enterPierSignal, pierArcadeActionLabel, QUAY_WALK_ENTRY, state } =
    runGameSandbox() as unknown as {
      makePierSignals: (rng: () => number) => R;
      enterPierSignal: (round: R, key: number) => void;
      pierArcadeActionLabel: () => string | null;
      QUAY_WALK_ENTRY: { x: number; z: number };
      state: { x: number; z: number; onFoot: boolean; phase: string };
    };
  const r = makePierSignals(() => 0.6);
  enterPierSignal(r, 1);
  assert.equal(r.mode, "learn");
  for (const n of [3, 4, 5]) {
    r.mode = "pick";
    for (const key of r.sequence.slice(0, n)) enterPierSignal(r, key);
  }
  assert.equal(r.mode, "won");
  assert.equal(r.cleared, 3);
  const lost = makePierSignals(() => 0.6);
  lost.mode = "pick";
  enterPierSignal(lost, 0);
  assert.equal(lost.mode, "lost");
  Object.assign(state, QUAY_WALK_ENTRY, { onFoot: false, phase: "running" });
  assert.equal(pierArcadeActionLabel(), null);
  state.onFoot = true;
  assert.match(pierArcadeActionLabel() ?? "", /Pier-Arcade/);
  state.x += 8;
  assert.equal(pierArcadeActionLabel(), null);
});

test("Neonhain: Fahrzeugsammlung speichert jeden Typ und ersten Fundbezirk nur einmal", () => {
  const { discoverVehicle } = runGameSandbox() as unknown as {
    discoverVehicle: (
      collection: Map<string, string>,
      model: string,
      x: number,
      z: number,
    ) => boolean;
  };
  const collection = new Map<string, string>();
  assert.equal(discoverVehicle(collection, "comet", -8, -8), true);
  assert.equal(discoverVehicle(collection, "comet", 10, 10), false);
  assert.equal(discoverVehicle(collection, "Komet GT", 10, 10), false);
  assert.equal(discoverVehicle(collection, "__proto__", 10, 10), false);
  assert.equal(discoverVehicle(collection, "chiron", Infinity, 10), false);
  assert.equal(discoverVehicle(collection, "chiron", 10, 10), true);
  assert.deepEqual(Array.from(collection), [
    ["comet", "Funkwerk"],
    ["chiron", "Kupferviertel"],
  ]);
});

test("Neonhain: Spielbudget bucht Teiltankung und Reparatur genau einmal", () => {
  type Ticket = { kind: string; label: string };
  type Budget = { balance: number; log: { cost: number; balance: number }[] };
  const { makeServiceBudget, bookService } = runGameSandbox() as unknown as {
    makeServiceBudget: () => Budget;
    bookService: (budget: Budget, ticket: Ticket, amount: number) => number;
  };
  const ledger = makeServiceBudget();
  const fuel = { kind: "fuel", label: "Hafenstraße" };
  const repair = { kind: "repair", label: "Werkstatt" };
  assert.equal(bookService(ledger, fuel, 0), 0);
  assert.equal(bookService(ledger, fuel, 30.000000000001), 30);
  assert.equal(bookService(ledger, fuel, 30), 0);
  assert.equal(bookService(ledger, repair, 1), 25);
  assert.equal(bookService(ledger, repair, 1), 0);
  assert.equal(ledger.balance, 195);
  assert.deepEqual(
    Array.from(ledger.log, (row) => row.balance),
    [195, 220],
  );
  for (let i = 0; i < 13; i++) bookService(ledger, { ...repair }, 1);
  assert.equal(ledger.log.length, 12);
  assert.ok(ledger.balance < 0);
});

test("Neonhain: Grafikverlust pausiert die Fahrt, startet sie aber nicht neu", () => {
  const { graphicsResumePhase } = runGameSandbox() as unknown as {
    graphicsResumePhase: (phase: string) => string;
  };
  assert.equal(graphicsResumePhase("running"), "paused");
  for (const phase of ["intro", "paused", "ended"]) {
    assert.equal(graphicsResumePhase(phase), phase);
  }
  assert.match(html, /canvas.addEventListener\("webglcontextrestored"/);
  assert.match(html, /mesh\.generation !== graphicsGeneration/);
});

test("Neonhain: Küstenwellen werden im Hafen sanft und lassen Kielwasser sichtbar", () => {
  assert.match(html, /uniform vec2 uShelteredQuay/);
  assert.match(inlineJs, /uniforms\.uShelteredQuay, NORTH_QUAY\.x, NORTH_QUAY\.z/);
  assert.match(html, /harbor = 1\.0-smoothstep\(29\.0,94\.0,length/);
  assert.match(html, /shelter = max\(harbor,channel\*0\.75\)/);
  assert.match(html, /chop = mix\(1\.0\+0\.25\*uWet,0\.33,shelter\)/);
  assert.match(html, /wave \*= chop/);
  assert.match(html, /wash=max\(wash,max\(wake\*0\.88,whitecap\)\)/);
});

test("Neonhain: sechs Straßenprofile werden genutzt und das Tragemodell bleibt dem Spieler", () => {
  const g = runGameSandbox();
  g.initPedestrians();
  assert.deepEqual([...new Set(Array.from(g.pedestrians, (p) => p.colorIdx))], [0, 1, 2, 3, 5, 6]);
  const [steady, shortStep] = g.pedestrians;
  Object.assign(steady, { t: 0.1, speed: 0.03, stepPhase: 0 });
  Object.assign(shortStep, { t: 0.1, speed: 0.03, stepPhase: 0 });
  g.state.x = -9999;
  g.updatePedestrians(0.5);
  assert.equal(steady.t, shortStep.t);
  assert.ok(shortStep.stepPhase > steady.stepPhase);
  assert.match(html, /model\[i\] \*= profile\.width/);
  assert.match(html, /model\[4 \+ i\] \*= profile\.height/);
});

test("Neonhain: Bäume, Fähnchen und Staub folgen demselben wechselnden Wind", () => {
  const { worldWindAt } = runGameSandbox();
  const calm = worldWindAt(8, false);
  const rain = worldWindAt(8, true);
  assert.ok(rain.strength > calm.strength);
  assert.ok(Math.abs(Math.hypot(rain.x, rain.z) - rain.strength) < 1e-8);
  assert.notEqual(worldWindAt(0, false).z, worldWindAt(52, false).z);
  assert.equal(worldWindAt(8, true, true).strength, 0);
  assert.match(html, /world\.xz \+= uWorldWind \* crown/);
  assert.match(html, /wind\.angle, 1\)\)/);
  assert.match(html, /p\.vx \+= wind\.x \* dt/);
});

test("Neonhain: spät sichtbar bleibende Markierungen ändern nicht das Tageslicht", () => {
  assert.match(html, /duskGuide = \(1\.0-smoothstep\(0\.22,0\.64,uDaylight\)\)/);
  assert.match(html, /mix\(color,max\(color,vColor\*vec3/);
  assert.match(html, /orientationFill.*smoothstep\(42\.0,106\.0,vDist\)/);
});

test("Neonhain: Straßenflicken, Betonporen und metallene Leuchten sind getrennte Materialien", () => {
  assert.match(html, /patchSeal = patch\*smoothstep/);
  assert.match(html, /concretePores = materialNoise/);
  assert.match(html, /brick = step\(0\.47,houseStyle\(materialHash/);
  assert.match(html, /hexToRgb\("#606975"\), 19, true\)/);
});

test("Neonhain: nasse Reflexe bleiben in Pfützen und richten sich nach den Lampen", () => {
  assert.match(html, /environment\*grazing\*puddle\*0\.15/);
  assert.match(html, /abs\(lengthwise\)\)\);/);
  assert.match(html, /longStreak\*0\.59\)\*water\*uWet/);
});

test("Neonhain: Küste blendet bei weitem Blick in denselben Horizont aus", () => {
  assert.match(html, /vec3 offshoreLandmarks\(vec3 sky,vec3 ray\)/);
  assert.match(html, /offset=position-uEye\.xz/);
  assert.match(html, /return offshoreLandmarks\(sky,ray\)/);
  assert.match(html, /skyRadiance\(-eyeSea\),smoothstep\(233\.0,384\.0,vDist\)/);
  assert.match(html, /float towerTop/);
});

test("Neonhain: Grafiktest vergleicht dieselbe Kamerafahrt und echte Bildintervalle", () => {
  const functions = inlineJs.slice(
    inlineJs.indexOf("      function graphicsProfile("),
    inlineJs.indexOf("      function endGraphicsTrial("),
  );
  const { graphicsProfile, graphicsTrialCamera, graphicsFrameTimes } = vm.runInNewContext(
    functions + "\n;({ graphicsProfile, graphicsTrialCamera, graphicsFrameTimes })",
  );
  for (const wet of [0, 1]) {
    const light = graphicsProfile(0.6, wet);
    const detail = graphicsProfile(1.25, wet);
    assert.ok(light.fogFar < detail.fogFar && light.districtRange < detail.districtRange);
    assert.equal(light.effects, false);
    assert.equal(detail.effects, true);
  }
  assert.equal(
    String(graphicsTrialCamera(-1, 125).position),
    String(graphicsTrialCamera(0, 125).position),
  );
  assert.equal(
    String(graphicsTrialCamera(2, 125).position),
    String(graphicsTrialCamera(1, 125).position),
  );
  assert.notEqual(
    String(graphicsTrialCamera(0, 125).position),
    String(graphicsTrialCamera(1, 125).position),
  );
  assert.equal(graphicsFrameTimes([16, 20, 33]), null);
  const measured = [40, 20, 16, 10, 25];
  assert.equal(String(graphicsFrameTimes(measured)), "20,40");
  assert.deepEqual(measured, [40, 20, 16, 10, 25]);
  assert.match(html, /now - trial\.last/);
  assert.match(html, /camera\.pos = originalCamera/);
  assert.match(html, /renderScale = savedScale/);
});

test("Neonhain: Wochenmarkt wechselt als derselbe Ort zwischen Verkauf und Feierabend", () => {
  const match = /function promenadeMarketOpen\(time\) \{[^}]+\}/.exec(inlineJs);
  assert.ok(match);
  const isOpen: (time: number) => boolean = vm.runInNewContext(`(${match[0]})`);
  assert.equal(isOpen(0.12), false);
  assert.equal(isOpen(0.29), true);
  assert.equal(isOpen(0.6), true);
  assert.equal(isOpen(0.79), false);
  for (const kind of ["produce", "flowers", "bakery"])
    assert.ok(html.includes(`kind: "${kind}", canopy:`));
  assert.match(html, /marketMeshes\[Number\(promenadeMarketOpen\(state\.timeOfDay\)\)\]/);
  assert.match(html, /id: "promenade-market"/);
});

test("Neonhain: Einkaufsstraße bündelt drei Sortimente und getrennte Ladenaktionen", () => {
  const match = /const EAST_SHOP_ROW_BANDS = (\[[^\]]+\]);/.exec(inlineJs);
  assert.ok(match);
  const bands: number[] = JSON.parse(match[1]);
  assert.equal(new Set([bands[0], bands[1], bands[3]]).size, 1);
  for (const name of ["Kleine Kombüse", "Fadenwerk", "Neonatelier"]) assert.ok(html.includes(name));
  assert.match(html, /state\.score \+= 35/);
  assert.match(html, /eastOutfit = nextShopSelection/);
  assert.match(html, /eastDesignSelection = nextShopSelection/);
  assert.match(html, /id="east-venue-selection"/);
});

test("Neonhain: drei verschiedene Wohnräume mit durchgehendem Rückweg", () => {
  const g = runGameSandbox();
  g.parkedCars.length = 0;
  g.trafficCars.length = 0;
  const homes = g.EAST_VENUES.filter((p) => p.kind === "home");
  assert.equal(homes.length, 4);
  assert.deepEqual([...new Set(homes.map((p) => p.layout))].sort(), [
    "courtyard",
    "loft",
    "studio",
  ]);
  for (const p of homes) {
    const stand = (x: number, z: number) => g.walkCanStand(p.x + x, p.z + p.facing * z);
    const interior = p.layout === "courtyard" ? 2.4 : 0;
    const steps = [
      [0, 6.7],
      [0, 0.6],
      [interior, 0.6],
      [interior, -3.8],
    ];
    for (const path of [steps, [...steps].reverse()]) {
      for (let i = 1; i < path.length; i++) {
        const [ax, az] = path[i - 1];
        const [bx, bz] = path[i];
        for (let j = 0; j <= 20; j++) {
          assert.ok(stand(ax + ((bx - ax) * j) / 20, az + ((bz - az) * j) / 20), p.id);
        }
      }
    }
    const obstruction =
      p.layout === "courtyard" ? [0, -2.05] : p.layout === "loft" ? [-3.1, -0.85] : [1.5, -1.65];
    assert.equal(stand(obstruction[0], obstruction[1]), false);
    assert.equal(g.eastVenueAt(p.x + interior, p.z - p.facing * 3.8)?.id, p.id);
    assert.equal(g.eastVenueAt(p.x, p.z + p.facing * 6.7), null);
  }
});

test("Neonhain: Hotel mit Straßen-Eingang, drei Etagen und sicherer Rückkehr", () => {
  const g = runGameSandbox();
  const h = g.PROMENADE_HOTEL;
  g.parkedCars.length = 0;
  g.trafficCars.length = 0;
  Object.assign(g.state, { phase: "running", onFoot: true, cruise: null, x: h.x, z: h.front });
  assert.equal(g.selectHotelFloor(2), false, "Aufzug nicht von der Straße abrufbar");
  for (let z = h.front - 1; z < h.z + 6; z += 0.25)
    assert.ok(g.walkCanStand(h.x, z), "freier Weg zur Rezeption und zum Aufzug bei " + z);
  assert.ok(!g.walkCanStand(h.x + 2.5, h.front), "Fenster ist keine Tür");
  g.state.z = h.z + 6;
  assert.ok(g.nearHotelLift());
  for (const level of [1, 2, 0]) {
    assert.ok(g.selectHotelFloor(level));
    assert.equal(
      g.walkingCameraGoal(g.state.x, g.state.z, 0).position[1],
      g.HOTEL_LEVELS[level].y + 2.27,
    );
    for (let z = h.z + 5.85; z > h.z - 7.5; z -= 0.25)
      assert.ok(g.hotelWalkCanStand(h.x, z), "durchgehender Flur");
    const [dx, dz] = g.HOTEL_LEVELS[level].furniture[0];
    assert.ok(!g.hotelWalkCanStand(h.x + dx, h.z + dz));
    assert.ok(!g.hotelWalkCanStand(h.x, h.front - 0.5), "Hauskante oben geschlossen");
  }
  assert.equal(g.selectHotelFloor(3), false);
  assert.ok(g.walkCanStand(h.x, h.front - 1));
});

test("Neonhain: Sonnenpassage verbindet zwei echte Läden und eine Galerie", () => {
  const g = runGameSandbox();
  const a = g.SUN_ARCADE;
  g.parkedCars.length = 0;
  g.trafficCars.length = 0;
  Object.assign(g.state, { phase: "running", onFoot: true, cruise: null, x: a.x, z: a.front - 1 });
  for (let z = a.front - 1; z < a.z + 3.55; z += 0.2)
    assert.ok(g.walkCanStand(a.x, z), "freier Mittelgang: " + z);
  for (const side of [-1, 1]) {
    for (let dx = 0; dx <= 4.2; dx += 0.2)
      assert.ok(g.walkCanStand(a.x + side * dx, a.z), "Ladeneingang: " + side);
    assert.ok(!g.walkCanStand(a.x + side * 2.15, a.z + 2.2));
    Object.assign(g.state, { x: a.x + side * 4.2, z: a.z });
    assert.equal(g.arcadeShopIndex(), (side + 1) / 2);
    assert.ok(g.previewArcadeShop());
    assert.equal(g.useArcadeLift(), false);
  }
  Object.assign(g.state, { x: a.x, z: a.z + 3.55 });
  assert.ok(g.nearArcadeLift());
  assert.ok(g.useArcadeLift());
  assert.equal(g.walkingCameraGoal(a.x, a.z, 0).position[1], a.upper + 2.27);
  assert.ok(g.arcadeUpperCanStand(a.x, a.z));
  assert.ok(!g.arcadeUpperCanStand(a.x, a.front - 0.1), "Galerie mit geschlossenem Rand");
  assert.ok(!g.previewArcadeShop(), "kein Einkauf durch eine Etage hindurch");
  assert.ok(g.useArcadeLift());
  assert.equal(g.walkingCameraGoal(a.x, a.z, 0).position[1], 2.27);
  assert.ok(g.walkCanStand(a.x, a.front - 1));
});

test("Neonhain: Passanten pendeln, kaufen ein und machen sichtbar Pause", () => {
  const g = runGameSandbox();
  g.parkedCars.length = g.trafficCars.length = g.eastTraffic.length = 0;
  for (const walker of g.EAST_STREET_WALKERS) {
    const morning = g.eastWalkerPose(walker, 7 / 24);
    const shop = g.eastWalkerPose(walker, 13 / 24);
    const pause = g.eastWalkerPose(walker, 16 / 24);
    assert.deepEqual(
      [morning.activity, shop.activity, pause.activity],
      ["commute", "shop", "pause"],
    );
    assert.deepEqual([morning.moving, shop.moving, pause.moving], [true, false, false]);
    assert.notEqual(shop.x, pause.x);
    assert.notEqual(shop.heading, pause.heading);
    assert.equal(g.eastWalkerPose(walker, 7 / 24, true).moving, false);
    assert.deepEqual(g.eastWalkerPose(walker, 0), g.eastWalkerPose(walker, 1));
    for (let tick = 0; tick < 240; tick++) {
      const current = g.eastWalkerPose(walker, tick / 240);
      const next = g.eastWalkerPose(walker, (tick + 1) / 240);
      assert.ok(Math.abs(current.x - next.x) < 2, "keine Ortswechsel per Sprung");
      assert.ok(g.walkCanStand(current.x, current.z), "bleibt auf freiem Gehweg");
    }
  }
});

test("Neonhain: Nacht, Tag und Stoßzeit ändern Ostverkehr ohne Sprünge in Sichtweite", () => {
  const g = runGameSandbox();
  assert.deepEqual(
    [2, 12, 8, 17].map((h) => g.eastTrafficPeriod(h / 24)),
    ["night", "day", "rush", "rush"],
  );
  const totals = ["night", "day", "rush"].map((k) =>
    g.eastTrafficDayTargets(8, k).reduce((a, b) => a + b, 0),
  );
  assert.ok(totals[0] < totals[1] && totals[1] < totals[2]);
  assert.ok(g.EAST_TRAFFIC_DAY.rush.pace < g.EAST_TRAFFIC_DAY.day.pace);
  g.initEastTraffic(8, null, "night");
  const nightModels = new Set(g.eastTraffic.map((car) => car.model));
  assert.equal(g.eastTraffic.length, totals[0]);
  assert.ok(!nightModels.has("marinaSpyder"));
  g.initEastTraffic(8, null, "day");
  assert.ok(g.eastTraffic.some((car) => car.model === "marinaSpyder"));
  const nearby = g.eastTraffic[0];
  const player = { x: nearby.x, z: nearby.z };
  const snapshot = [...g.eastTraffic];
  assert.ok(g.adjustEastDayTraffic("night", 8, player, [player.x, 2, player.z]));
  const removed = snapshot.find((car) => !g.eastTraffic.includes(car))!;
  assert.ok(Math.hypot(removed.x - player.x, removed.z - player.z) > 240);
  assert.ok(g.eastTraffic.includes(nearby));
  const before = new Set(g.eastTraffic);
  assert.ok(g.adjustEastDayTraffic("rush", 8, player, [player.x, 2, player.z]));
  const added = g.eastTraffic.find((car) => !before.has(car))!;
  assert.ok(Math.hypot(added.x - player.x, added.z - player.z) > 240);
  assert.ok(g.EAST_TRAFFIC_DAY.rush.models.includes(added.model));
});

test("Neonhain: Linienbus hält, Lieferwagen parkt, Hafenfähre wartet und legt ab", () => {
  const g = runGameSandbox();
  g.parkedCars.length = g.trafficCars.length = g.eastTraffic.length = 0;
  Object.assign(g.state, { phase: "paused", onFoot: true, x: 671, z: 92, timeOfDay: 0.5 });
  g.initEastServices();
  const [bus, van] = g.eastServiceTraffic;
  assert.equal(bus.serviceRole, "bus");
  assert.equal(van.serviceRole, "delivery");
  let busHalted = false,
    vanParked = false,
    busMoved = false,
    vanMoved = false;
  for (let n = 0; n < 460; n++) {
    g.updateTraffic(0.06);
    if (bus.atService > 2) {
      busHalted = true;
      assert.equal(bus.speed, 0);
      assert.ok(Math.abs(bus.z + 109.3) < 0.02);
      assert.ok(g.eastServiceDistance(bus) < 0.01);
    }
    if (van.atService > 2) {
      vanParked = true;
      assert.equal(van.speed, 0);
      assert.ok(Math.abs(van.z - 106.2) < 0.02);
      assert.ok(van.pullCommitted);
    }
    if (busHalted && bus.atService === 0 && bus.speed > 2) busMoved = true;
    if (vanParked && van.atService === 0 && van.speed > 2) vanMoved = true;
  }
  assert.ok(busHalted && vanParked && busMoved && vanMoved);
  const ferryStart = g.roleFerryPose(0);
  assert.deepEqual(g.roleFerryPose(18), ferryStart);
  assert.ok(ferryStart.waiting);
  const sailing = g.roleFerryPose(37);
  assert.equal(sailing.waiting, false);
  assert.ok(Math.hypot(sailing.x - ferryStart.x, sailing.z - ferryStart.z) > 5);
  assert.deepEqual(g.roleFerryPose(58), ferryStart);
});

test("Neonhain: Sporthalle und Außenparcours sind ohne Seitenwechsel spielbar", () => {
  const g = runGameSandbox();
  g.parkedCars.length =
    g.trafficCars.length =
    g.eastTraffic.length =
    g.eastServiceTraffic.length =
      0;
  const h = g.SPORT_HALL;
  Object.assign(g.state, { phase: "running", onFoot: true, x: h.x, z: h.z });
  for (let z = h.front - 1; z < h.z + 3; z += 0.24)
    assert.ok(g.walkCanStand(h.x, z), "Eingang zur Halle");
  assert.ok(!g.walkCanStand(h.x + 3, h.front));
  assert.ok(g.sportAct());
  for (let i = 0; i < 5; i++) {
    g.updateSportRun(i === 0 ? 0.783 : 1.35);
    assert.ok(g.sportAct());
  }
  assert.equal(g.getSportResult(), "5/5 Rhythmustreffern");
  const [start] = g.SPORT_RUN;
  Object.assign(g.state, { x: start[0], z: start[1] });
  assert.ok(g.sportAct());
  for (let i = 1; i < g.SPORT_RUN.length; i++) {
    const [ax, az] = g.SPORT_RUN[i - 1],
      [bx, bz] = g.SPORT_RUN[i];
    for (let n = 0; n <= 20; n++)
      assert.ok(g.walkCanStand(ax + ((bx - ax) * n) / 20, az + ((bz - az) * n) / 20));
    Object.assign(g.state, { x: bx, z: bz });
    g.updateSportRun(2);
  }
  assert.equal(g.getSportResult(), "Slalom geschafft · 8.0 s");
  assert.equal(g.state.phase, "running");
  Object.assign(g.state, { x: start[0], z: start[1] });
  assert.ok(g.sportAct());
  g.updateSportRun(25);
  assert.match(g.getSportResult(), /Zeit abgelaufen/);
});

test("Neonhain: Marktumleitung und Ausweichparkplatz reagieren auf reale Zustände", () => {
  const g = runGameSandbox();
  assert.equal(g.cityDetourNotice(24, 90, true, 0.5, []), null);
  assert.equal(g.cityDetourNotice(24, 90, true, 0.1, [])[0], "Wochenmarkt geschlossen");
  assert.equal(g.cityDetourNotice(24, 90, false, 0.1, []), null);
  g.parkedCars.length = g.trafficCars.length = g.eastTraffic.length = 0;
  for (const path of [g.MARKET_CAFE_DETOUR, g.SUN_PARKING.approach]) {
    for (let i = 1; i < path.length; i++) {
      const [x0, z0] = path[i - 1],
        [x1, z1] = path[i];
      for (let j = 0; j <= 100; j++) {
        const x = x0 + ((x1 - x0) * j) / 100,
          z = z0 + ((z1 - z0) * j) / 100;
        assert.ok(g.walkCanStand(x, z), `Umleitungsweg frei bei ${x}, ${z}`);
      }
    }
  }
  g.initParkedCars();
  assert.equal(g.sunParkingStatus(g.parkedCars).main.length, 0);
  assert.equal(g.sunParkingStatus(g.parkedCars).overflow.length, 2);
  assert.match(g.cityDetourNotice(625, 124, false, 0.5, g.parkedCars)[1], /Ausweichplätzen/);
  const remaining = g.parkedCars.filter((c) => c.x !== 623 || c.z !== 130);
  assert.equal(g.sunParkingStatus(remaining).main[0][0], 623);
  assert.match(g.cityDetourNotice(625, 124, false, 0.5, remaining)[1], /1 von 2/);
  const full = [...g.parkedCars, ...g.SUN_PARKING.overflow.map(([x, z]) => ({ x, z, heading: 0 }))];
  assert.match(g.cityDetourNotice(625, 124, false, 0.5, full)[1], /ebenfalls belegt/);
  assert.equal(g.cityDetourNotice(600, 110, false, 0.5, full), null);
  const bayVehicle = g.parkedCars.find((c) => c.x === 623 && c.z === 130)!;
  Object.assign(g.state, { x: 621.2, z: 130, onFoot: true, phase: "running" });
  g.toggleVehicle();
  assert.equal(g.state.onFoot, false);
  assert.equal(g.state.carId, bayVehicle.model);
  assert.equal(g.sunParkingStatus(g.parkedCars).main.length, 1);
});

test("Neonhain: drei freie Unterkünfte mit eigenem Stellplatz und sicherem Ausgang", () => {
  const g = runGameSandbox();
  assert.equal(g.homeStartPlan("constructor"), null);
  const visits = ["loft", "studio", "courtyard"];
  const views = new Set<string>();
  for (const key of visits) {
    g.initParkedCars();
    Object.assign(g.state, {
      phase: "intro",
      onFoot: false,
      carId: "kaito",
      vehicleProfile: "kaito",
    });
    const home = g.homeStartPlan(key)!;
    views.add(home.view);
    const spot = g.safeHomeParking(home);
    assert.ok(spot, `Stellplatz für ${key}`);
    const blocker = { x: spot[0], z: spot[1], heading: Math.PI / 2 };
    g.parkedCars.push(blocker);
    assert.notDeepEqual(g.safeHomeParking(home), spot, "keine Doppelbelegung");
    g.parkedCars.pop();
    assert.ok(g.placeHomeStart(key));
    assert.equal(g.eastVenueAt(g.state.x, g.state.z)?.id, home.venue.id);
    assert.ok(g.state.onFoot);
    assert.equal(g.getRememberedHome(), null, "bloße Auswahl merkt keinen Standard");
    const car = g.parkedCars.find((p) => p.x === spot[0] && p.z === spot[1]);
    assert.ok(car?.leftByPlayer);
    for (let i = 0; i <= 30; i++) {
      const t = i / 30;
      assert.ok(g.walkCanStand(home.x + (home.venue.x - home.x) * t, home.z), key + " Flur");
      assert.ok(
        g.walkCanStand(
          home.venue.x,
          home.z + (home.venue.z + 6.65 * home.venue.facing - home.z) * t,
        ),
        key + " Tür",
      );
    }
  }
  assert.equal(views.size, 3);
  assert.equal(g.startFromHome(), false, "ohne ausdrückliche Auswahl kein Start");
});

test("Neonhain: Bezirkspass zählt echte unterschiedliche Aktivitäten und zahlt nur einmal", () => {
  const g = runGameSandbox();
  assert.equal(g.finishDistrictGoal(g.serviceBudget, g.districtStanding, "unknown", "meal"), 0);
  assert.equal(g.finishDistrictGoal(g.serviceBudget, g.districtStanding, "wellen", "toString"), 0);
  const clothes = g.EAST_VENUES.find(
    (v) => v.id.startsWith("Wellenstadt-") && v.kind === "clothes",
  )!;
  const restaurant = g.EAST_VENUES.find(
    (v) => v.id.startsWith("Wellenstadt-") && v.kind === "restaurant",
  )!;
  g.useEastVenue(clothes);
  g.useEastVenue(clothes);
  assert.equal(g.districtStanding.get("wellen").size, 1);
  assert.equal(g.serviceBudget.balance, 250);
  g.useEastVenue(restaurant);
  g.useEastVenue(restaurant);
  assert.equal(g.districtStanding.get("wellen").size, 2);
  assert.equal(g.serviceBudget.balance, 270);
  Object.assign(g.state, { phase: "running", onFoot: true, x: g.SPORT_HALL.x, z: g.SPORT_HALL.z });
  g.sportAct();
  for (let i = 0; i < 5; i++) {
    g.updateSportRun(i === 0 ? 0.783 : 1.35);
    g.sportAct();
  }
  assert.equal(g.serviceBudget.balance, 270, "ein Sportziel allein zahlt nicht");
  const [start] = g.SPORT_RUN;
  Object.assign(g.state, { x: start[0], z: start[1] });
  assert.ok(g.sportAct());
  for (const [x, z] of g.SPORT_RUN.slice(1)) {
    Object.assign(g.state, { x, z });
    g.updateSportRun(2);
  }
  assert.equal(g.districtStanding.get("sonne").size, 2);
  assert.equal(g.serviceBudget.balance, 295);
  assert.deepEqual(
    Array.from(g.serviceBudget.log, (r) => r.credit),
    [25, 20],
  );
  g.resetRun();
  assert.equal(g.finishDistrictGoal(g.serviceBudget, g.districtStanding, "wellen", "meal"), 0);
  assert.equal(g.finishDistrictGoal(g.serviceBudget, g.districtStanding, "sonne", "slalom"), 0);
  assert.equal(g.serviceBudget.balance, 295);
  assert.equal(g.bookService(g.serviceBudget, { kind: "repair", label: "Werkstatt" }, 1), 25);
  assert.equal(g.serviceBudget.balance, 270);
});

test("Neonhain: Abstimmungsprofile ändern Parameter je Modell und lassen sich gezielt zurücksetzen", () => {
  const g = runGameSandbox();
  assert.equal(g.driveTuningSpec("kaito", "invalid").accel, 34);
  assert.ok(
    g.driveTuningSpec("kaito", "comfort").grip > g.driveTuningSpec("kaito", "original").grip,
  );
  assert.ok(
    g.driveTuningSpec("kaito", "allterrain").grass < g.driveTuningSpec("kaito", "original").grass,
  );
  Object.assign(g.state, { phase: "paused" });
  g.activateVehicle("kaito");
  assert.ok(g.setDriveTuning("track"));
  assert.equal(g.carAccel, 34 * 1.1);
  assert.equal(g.getDriveGrassLoss(), 0.47);
  g.activateVehicle("transit");
  assert.ok(g.setDriveTuning("allterrain"));
  assert.equal(g.carAccel, 26 * 0.94);
  assert.equal(g.getDriveGrassLoss(), 0.12);
  g.activateVehicle("kaito");
  assert.equal(g.carAccel, 34 * 1.1, "Kaito-Profil vom Modellwechsel nicht verloren");
  assert.ok(g.setDriveTuning("original"));
  assert.equal(g.carAccel, 34);
  g.activateVehicle("transit");
  assert.equal(g.getDriveGrassLoss(), 0.12, "anderes Auto nicht zurückgesetzt");
  g.state.phase = "running";
  assert.equal(g.setDriveTuning("track"), false);
  assert.equal(g.getDriveGrassLoss(), 0.12);
});

test("Neonhain: Strecke zieht auf Asphalt stärker an, Gelände hält auf Gras das Tempo", () => {
  const g = runGameSandbox();
  const grass = [...g.parkPatches.values()][0]!;
  assert.ok(grass);
  g.colliders.length = g.trafficCars.length = g.parkedCars.length = g.eastTraffic.length = 0;
  const speed = (preset: string, x: number, z: number) => {
    Object.assign(g.state, {
      x,
      z,
      heading: 0,
      speed: 0,
      vx: 0,
      vz: 0,
      onFoot: false,
      phase: "paused",
      fuel: 100,
    });
    g.activateVehicle("kaito");
    assert.ok(g.setDriveTuning(preset));
    g.state.phase = "running";
    g.state.input.gas = true;
    for (let i = 0; i < 10; i++) g.updateCar(0.025);
    return g.state.speed;
  };
  assert.ok(speed("track", 0, 0) > speed("original", 0, 0) * 1.07);
  assert.ok(speed("allterrain", grass.cx, grass.cz) > speed("track", grass.cx, grass.cz) * 1.2);
});

test("Neonhain: zwei Möbelplätze pro Haus halten Türen, Wege und den Spieler frei", () => {
  const g = runGameSandbox();
  assert.equal(g.setHomeFurniture("left", "plant"), false, "außerhalb kein Umbau");
  for (const home of g.EAST_VENUES.filter((v) => v.kind === "home")) {
    Object.assign(g.state, {
      phase: "paused",
      onFoot: true,
      x: home.x,
      z: home.z + home.facing * 0.9,
    });
    assert.equal(g.setHomeFurniture("door", "table"), false);
    assert.equal(g.setHomeFurniture("left", "constructor"), false);
    assert.ok(g.setHomeFurniture("left", "table"), home.id + " Fenster links");
    assert.ok(g.setHomeFurniture("right", "stool"), home.id + " Fenster rechts");
    const [x, z] = g.homeFurnitureAnchor(home, "left");
    assert.ok(!g.walkCanStand(x, z));
    for (let i = 0; i < 36; i++)
      assert.ok(
        g.walkCanStand(home.x, home.z + home.facing * (0.6 + i * 0.17)),
        home.id + " freier Haupteingang",
      );
    assert.ok(g.setHomeFurniture("left", null));
    assert.ok(g.walkCanStand(x, z), home.id + " Fläche wieder frei");
    Object.assign(g.state, { x, z });
    assert.equal(g.setHomeFurniture("left", "plant"), false, "nicht auf Spieler stellen");
    Object.assign(g.state, { x: home.x, z: home.z + home.facing * 0.9 });
    assert.ok(g.setHomeFurniture("left", "plant"));
    assert.equal(g.placedHomeFurniture.get(home.id + ":left").key, "plant");
  }
  assert.equal(g.placedHomeFurniture.size, 8);
});

test("Neonhain: Werkstattvorschau hat vier echte Varianten und Verwerfen ändert das Fahrzeug nicht", () => {
  const g = runGameSandbox();
  assert.equal(g.normalizeWorkshopStyle({ paint: "constructor" }).paint, "stock");
  const model = "marinaSpyder";
  g.activateVehicle(model);
  const oldColor = g.state.vehicleColor;
  const length = (style: object) =>
    g.buildCar(oldColor, model, true, g.normalizeWorkshopStyle(style));
  assert.notDeepEqual(length({ rim: "bronze" }), length({}));
  assert.notDeepEqual(length({ seat: "berry" }), length({}));
  assert.ok(length({ body: "sport" }).length > length({}).length);
  assert.notDeepEqual(g.buildSeatSample("sand"), g.buildSeatSample("berry"));
  const v = { paint: "copper", rim: "bronze", seat: "sand", body: "sport" };
  assert.equal(g.state.vehicleColor, oldColor);
  g.discardWorkshop();
  assert.equal(g.state.vehicleColor, oldColor);
  assert.ok(g.commitWorkshop(v));
  assert.equal(g.state.vehicleColor, "#af6745");
  v.paint = "ice";
  assert.equal(g.state.vehicleVisual.paint, "copper", "übernimmt keine veränderliche Referenz");
  g.discardWorkshop();
  assert.equal(g.state.vehicleColor, "#af6745");
  assert.ok(g.commitWorkshop({ paint: "stock" }));
  assert.equal(g.state.vehicleColor, oldColor);
  g.state.phase = "running";
  assert.equal(g.commitWorkshop({ paint: "ice" }), false);
  g.state.phase = "paused";
  assert.ok(g.commitWorkshop({ paint: "ice", rim: "bronze", seat: "sand", body: "tour" }));
  g.parkedCars.length = g.trafficCars.length = g.eastTraffic.length = 0;
  Object.assign(g.state, { phase: "running", onFoot: false, speed: 0, x: 0, z: 0 });
  g.toggleVehicle();
  const parked = g.parkedCars[0]!;
  assert.equal(parked.visual.rim, "bronze");
  assert.equal(parked.visual.body, "tour");
  assert.equal(parked.color, "#dce5ed");
  g.toggleVehicle(parked);
  assert.equal(g.state.vehicleVisual.seat, "sand");
  assert.equal(g.state.vehicleColor, "#dce5ed");
});

test("Neonhain: Kamera, Helmlicht und Wanderschuhe nutzen echte, getrennte Freizeitfunktionen", () => {
  const g = runGameSandbox();
  assert.equal(g.setActivityGear("unknown", true), false);
  assert.equal(g.activityCameraFov(true, true), 43);
  assert.equal(g.activityCameraFov(false, true), 64);
  assert.equal(g.activityWalkingSpeed(0, true), 5.2);
  assert.ok(g.activityWalkingSpeed(1, true) > g.activityWalkingSpeed(1, false));
  g.colliders.length = g.trafficCars.length = g.parkedCars.length = g.eastTraffic.length = 0;
  assert.equal(g.activityLampRange(0, 0, 0, false, 0.1), 0);
  assert.equal(g.activityLampRange(0, 0, 0, true, 0.5), 0);
  const open = g.activityLampRange(0, 0, 0, true, 0.1);
  assert.equal(open, 4.65);
  g.colliders.push({ x0: -1, x1: 1, z0: 2, z1: 2.4 });
  assert.ok(g.activityLampRange(0, 0, 0, true, 0.1) < open * 0.5, "Licht endet vor Hindernissen");
});

test("Neonhain: drei Garagenbuchten behalten die jeweils richtig geparkten Modelle", () => {
  const g = runGameSandbox();
  g.parkedCars.length = g.trafficCars.length = g.eastTraffic.length = 0;
  const models = ["marinaSpyder", "transit", "kaito"];
  assert.equal(g.NEON_HOME_BAYS.length, models.length);
  for (const [i, bay] of g.NEON_HOME_BAYS.entries()) {
    const car = { x: bay.x, z: bay.z, h: bay.heading, hl: 2.1, hw: 1.0 };
    for (const box of g.colliders)
      assert.ok(
        !g.nbSat(car, {
          x: (box.x0 + box.x1) / 2,
          z: (box.z0 + box.z1) / 2,
          h: 0,
          hw: (box.x1 - box.x0) / 2,
          hl: (box.z1 - box.z0) / 2,
        }),
        "kein unsichtbares Hindernis in Platz " + i,
      );
    for (const other of g.NEON_HOME_BAYS.slice(0, i))
      assert.ok(Math.hypot(bay.x - other.x, bay.z - other.z) > 4.4);
    Object.assign(g.state, {
      x: bay.x,
      z: bay.z,
      heading: bay.heading,
      phase: "running",
      onFoot: false,
      speed: 0,
    });
    assert.equal(g.homeBayFor({ x: bay.x, z: bay.z, heading: 0, leftByPlayer: true }), null);
    g.activateVehicle(models[i]);
    g.toggleVehicle();
    assert.ok(g.state.onFoot);
    assert.equal(g.homeBayOccupant(i, g.parkedCars).model, models[i]);
  }
  for (const [i, model] of models.entries())
    assert.equal(g.homeBayOccupant(i, g.parkedCars).model, model);
  const car = g.homeBayOccupant(1, g.parkedCars);
  g.toggleVehicle(car);
  assert.equal(g.state.carId, "transit");
  assert.equal(g.homeBayOccupant(1, g.parkedCars), null);
  assert.equal(g.homeBayOccupant(0, g.parkedCars).model, "marinaSpyder");
  assert.equal(g.homeBayOccupant(2, g.parkedCars).model, "kaito");
});

test("Neonhain: Spielstand stellt nur validierte Daten und drei sichere Garagenplätze wieder her", () => {
  const g = runGameSandbox();
  const saved = g.captureNeonhainSave();
  saved.score = 42;
  saved.balance = 260;
  saved.garage = [saved.active, null, { ...saved.active, model: "comet", fuel: 31 }];
  saved.tuning = [["kaito", "comfort"]];
  saved.receipts = ["wellen:meal", "wellen:outfit"];
  g.parkedCars.length = g.trafficCars.length = g.eastTraffic.length = 0;
  assert.equal(
    g.restoreNeonhainSave({ ...saved, garage: [{ model: "constructor" }, null, null] }),
    false,
  );
  assert.equal(g.state.score, 0);
  assert.ok(g.restoreNeonhainSave(saved));
  assert.equal(g.state.score, 42);
  assert.equal(g.serviceBudget.balance, 260);
  assert.equal(g.homeBayOccupant(0, g.parkedCars).model, "kaito");
  assert.equal(g.homeBayOccupant(1, g.parkedCars), null);
  assert.equal(g.homeBayOccupant(2, g.parkedCars).fuel, 31);
  assert.equal(g.carAccel, 34 * 0.93);
  assert.equal(g.finishDistrictGoal(g.serviceBudget, g.districtStanding, "wellen", "meal"), 0);
  assert.ok(g.restoreNeonhainSave({ ...saved, activeBay: 2, garage: [null, null, saved.active] }));
  assert.equal(g.parkedCars.length, 1, "wiederholtes Laden erzeugt keine Duplikate");
  assert.ok(g.state.onFoot, "beim Laden steht der Spieler neben dem bereits geparkten Auto");
  assert.equal(g.captureNeonhainSave().activeBay, 2);
  const npc = g.pedestrianMeshes[3][0];
  const defaultPlayer = g.playerPedestrianMesh(3, 0);
  assert.ok(defaultPlayer.count > npc.count, "Kleidungsdetails erweitern die Spielerfigur");
  assert.equal(g.playerPedestrianMesh(3, 0), defaultPlayer);
  const face = {
    skin: "#795444",
    hair: "#312726",
    iris: "#427087",
    headWidth: 120,
    headHeight: 100,
    jaw: 80,
    eyes: 110,
    nose: 100,
    mouth: 110,
  };
  assert.equal(g.restoreNeonhainSave({ ...saved, face: { ...face, jaw: 500 } }), false);
  assert.equal(g.captureNeonhainSave().face, undefined);
  assert.ok(g.restoreNeonhainSave({ ...saved, face }));
  assert.deepEqual(JSON.parse(JSON.stringify(g.captureNeonhainSave().face)), face);
  const styledPlayer = g.playerPedestrianMesh(3, 0);
  assert.notEqual(styledPlayer, defaultPlayer);
  assert.notEqual(styledPlayer.vertices, defaultPlayer.vertices);
  assert.equal(g.pedestrianMeshes[3][0], npc, "NPC-Geometrie bleibt unverändert");
  assert.ok(g.restoreNeonhainSave(saved));
  assert.equal(g.captureNeonhainSave().face, undefined);
  g.state.phase = "running";
  assert.equal(g.restoreNeonhainSave({ ...saved, score: 77 }), false);
  assert.equal(g.state.score, 42);
});

test("Neonhain: drei Hafenboote fahren unterschiedlich und lassen Spieler nur am Steg aussteigen", () => {
  const g = runGameSandbox();
  assert.ok(g.NEON_LAUNCH_SPECS.length >= 3);
  const speeds: number[] = [];
  for (const [index, spec] of g.NEON_LAUNCH_SPECS.slice(0, 3).entries()) {
    const berth = g.NEON_LAUNCH_DOCKS[index];
    Object.assign(g.state, {
      phase: "running",
      onFoot: true,
      cruise: null,
      x: berth.walkX,
      z: berth.walkZ,
    });
    assert.ok(g.walkCanStand(berth.walkX, berth.walkZ), spec.name);
    assert.ok(g.useNorthLaunch(), spec.name);
    const craft = g.currentCruisePose();
    assert.equal(craft.index, index);
    for (let i = 0; i < 34; i++) assert.ok(g.stepNorthLaunch(craft, 1, 0, 0.05));
    assert.ok(craft.z < berth.z - 2.0);
    speeds[index] = craft.speed;
    const angle = craft.yaw;
    g.stepNorthLaunch(craft, 0.5, 1, 0.05);
    assert.ok(craft.yaw > angle);
    assert.equal(g.useNorthLaunch(), false, "Aussteigen im Wasser nicht erlaubt");
    Object.assign(craft, { x: berth.x, z: berth.z, speed: 0 });
    assert.equal(g.northLaunchMooring(craft).index, index);
    assert.ok(g.useNorthLaunch());
    assert.ok(g.state.onFoot);
    assert.equal(g.state.z, berth.walkZ);
  }
  assert.ok(speeds[2] > speeds[0] && speeds[0] > speeds[1]);
  const d = g.NEON_LAUNCH_DOCKS[0];
  const craft = { index: 0, x: d.x, z: d.z, yaw: 0, speed: 3 };
  let stopped = false;
  for (let n = 0; n < 200; n++)
    if (!g.stepNorthLaunch(craft, 1, 0, 0.05)) {
      stopped = true;
      break;
    }
  assert.ok(stopped && g.northLaunchWater(craft.x, craft.z, g.NEON_LAUNCH_SPECS[0].radius));
});

test("Neonhain: Seilbahn bringt den Spieler hinauf und wieder hinunter", () => {
  const g = runGameSandbox();
  const [a, b] = g.NEON_CABLE_STATIONS;
  assert.ok(g.walkCanStand(a.exitX, a.exitZ), "Talstation erreichbar");
  Object.assign(g.state, { phase: "running", onFoot: true, x: a.exitX, z: a.exitZ });
  assert.ok(g.useNeonCable());
  assert.equal(g.state.cruise.mode, "cable");
  g.updateHarborCruise(g.NEON_CABLE_SECONDS / 2);
  assert.ok(!g.useNeonCable(), "keine Tür während der Fahrt");
  const middle = g.currentCruisePose();
  assert.ok(middle.altitude > a.y + 3.5);
  assert.ok(g.walkingCameraGoal(a.exitX, a.exitZ, 0).position[1] < 4);
  g.updateHarborCruise(g.NEON_CABLE_SECONDS);
  assert.ok(g.useNeonCable());
  assert.ok(g.getCableDeck() && g.state.onFoot);
  assert.ok(g.cableDeckContains(g.state.x, g.state.z));
  assert.ok(g.walkingCameraGoal(b.exitX, b.exitZ, 0).position[1] > 9);
  assert.ok(!g.cableDeckContains(b.exitX + 4, b.exitZ));
  assert.ok(g.useNeonCable());
  assert.equal(g.state.cruise.from, 1);
  g.updateHarborCruise(g.NEON_CABLE_SECONDS);
  assert.ok(g.useNeonCable());
  assert.equal(g.getCableDeck(), false);
  assert.equal(g.state.x, a.exitX);
  assert.equal(g.state.z, a.exitZ);
});

test("Neonhain: zwei Buslinien mit Umstieg ohne Neustart", () => {
  const g = runGameSandbox();
  const { north, south, airport } = g.NEON_BUS_STOPS;
  g.parkedCars.length =
    g.trafficCars.length =
    g.eastTraffic.length =
    g.eastServiceTraffic.length =
      0;
  for (const stop of [north, south, airport]) assert.ok(g.walkCanStand(stop.x, stop.z), stop.name);
  Object.assign(g.state, { phase: "running", onFoot: true, x: south.x, z: south.z });
  assert.equal(g.boardNeonBus(1), false);
  assert.ok(g.boardNeonBus(0));
  assert.equal(g.exitNeonBus(), false);
  g.updateHarborCruise(7);
  const mid = g.currentCruisePose();
  assert.ok(mid.z < south.z - 15 && mid.z > north.z);
  g.updateHarborCruise(30);
  assert.ok(g.exitNeonBus());
  assert.equal(g.state.z, north.z);
  assert.ok(g.boardNeonBus(1), "in Wellenstadt auf Linie 2 umsteigen");
  g.updateHarborCruise(40);
  assert.ok(g.exitNeonBus());
  assert.equal(g.state.x, airport.x);
  assert.equal(g.state.phase, "running");
  assert.ok(g.state.onFoot);
  assert.equal(g.NEON_BUS_LINES.length, 2);
});

test("Neonhain: Zug öffnet die Türen an beiden Bahnhöfen und fährt in beide Richtungen", () => {
  const g = runGameSandbox();
  const [west, east] = g.NEON_TRAIN_STOPS;
  g.parkedCars.length =
    g.trafficCars.length =
    g.eastTraffic.length =
    g.eastServiceTraffic.length =
      0;
  assert.ok(g.walkCanStand(west.x, west.walkZ));
  assert.ok(g.walkCanStand(east.x, east.walkZ));
  Object.assign(g.state, { phase: "running", onFoot: true, x: east.x, z: east.walkZ });
  assert.ok(g.useNeonTrain(), "leeren Zug an anderen Bahnhof rufen");
  assert.equal(g.state.cruise, null);
  assert.equal(g.useNeonTrain(), false, "Zug kommt erst noch");
  g.updateEmptyNeonTrain(35);
  assert.ok(g.useNeonTrain());
  g.updateHarborCruise(12);
  assert.ok(g.currentCruisePose().altitude > 3.9);
  assert.equal(g.useNeonTrain(), false, "keine Tür während der Fahrt");
  g.updateHarborCruise(30);
  assert.ok(g.canExitNeonTrain());
  assert.ok(g.useNeonTrain());
  assert.equal(g.state.x, west.x);
  assert.ok(g.useNeonTrain());
  g.updateHarborCruise(30);
  assert.ok(g.useNeonTrain());
  assert.equal(g.state.x, east.x);
  assert.equal(g.state.phase, "running");
});

test("Neonhain: Autofähre bringt Fahrer und dasselbe Auto auf beide Inseln", () => {
  const g = runGameSandbox();
  const [west, east] = g.NEON_CAR_FERRY_STOPS;
  g.parkedCars.length =
    g.trafficCars.length =
    g.eastTraffic.length =
    g.eastServiceTraffic.length =
      0;
  assert.ok(g.safeCarFerryExit(west));
  assert.ok(g.safeCarFerryExit(east));
  g.activateVehicle("porsche911", "#aabbcc");
  Object.assign(g.state, {
    phase: "running",
    onFoot: false,
    x: west.x,
    z: west.z,
    fuel: 34,
    damage: 12,
    speed: 3,
  });
  assert.equal(g.useCarFerry(), false, "erst anhalten");
  g.state.speed = 0;
  assert.ok(g.useCarFerry());
  assert.equal(g.useCarFerry(), false, "mitten auf dem Wasser nicht abfahren");
  g.updateHarborCruise(12);
  const mid = g.currentCruisePose();
  assert.ok(mid.x > west.boatX && mid.x < east.boatX);
  g.updateHarborCruise(25);
  assert.ok(g.useCarFerry());
  assert.equal(g.state.x, east.x);
  assert.equal(g.state.fuel, 34);
  assert.equal(g.state.damage, 12);
  assert.equal(g.state.vehicleColor, "#aabbcc");
  assert.ok(g.useCarFerry());
  g.updateHarborCruise(25);
  assert.ok(g.useCarFerry());
  assert.equal(g.state.x, west.x);
  assert.equal(g.state.carId, "porsche911");
  assert.equal(g.state.phase, "running");
});

test("Neonhain: Flugboot startet vom Wasser und setzt in der Bucht wieder auf", () => {
  const g = runGameSandbox();
  const a = g.NEON_AMPHIBIAN_PAD;
  Object.assign(g.state, { phase: "running", onFoot: true, x: a.walkX, z: a.walkZ });
  assert.ok(g.walkCanStand(a.walkX, a.walkZ));
  assert.ok(g.useNeonAmphibian());
  const c = g.state.cruise;
  assert.equal(c.mode, "amphi");
  assert.equal(c.stage, "water");
  for (let i = 0; i < 57; i++) g.stepNeonAmphibian(c, 1, 0, 0, 0.05);
  assert.equal(c.stage, "air");
  assert.ok(c.height > 2);
  assert.ok(c.z < a.z - 12);
  for (let i = 0; i < 16; i++) g.stepNeonAmphibian(c, 0.4, 0, 0, 0.05);
  assert.ok(g.amphibianLandingReady(c));
  assert.ok(g.useNeonAmphibian());
  assert.equal(c.stage, "landing");
  for (let i = 0; i < 80; i++) g.stepNeonAmphibian(c, 0, 0, 0, 0.05);
  assert.equal(c.height, 0);
  assert.equal(c.stage, "water");
  assert.equal(g.state.phase, "running");
  const landing = g.currentCruisePose();
  assert.ok(landing.z < a.z - 25, "tatsächlich über einen größeren Teil der Bucht bewegt");
  assert.ok(g.northLaunchWater(c.x, c.z, 3.3));
});

test("Neonhain: drei Altstadtgassen verbinden den Markt mit beiden offenen Hallen", () => {
  const g = runGameSandbox(),
    q = g.NEON_OLD_TOWN;
  g.parkedCars.length =
    g.trafficCars.length =
    g.eastTraffic.length =
    g.eastServiceTraffic.length =
      0;
  const walk = (x0: number, z0: number, x1: number, z1: number) => {
    for (let i = 0; i <= 100; i++) {
      const t = i / 100,
        x = x0 + (x1 - x0) * t,
        z = z0 + (z1 - z0) * t;
      assert.ok(g.walkCanStand(x, z), `freie Gasse bei ${x},${z}`);
    }
  };
  assert.equal(q.alleys.length, 3);
  for (const x of q.alleys) {
    walk(q.square.x, q.north, x, q.north);
    walk(x, q.north, x, q.south);
    for (const hall of q.halls) {
      walk(x, q.south, hall.x, q.south);
      walk(hall.x, q.south, hall.x, hall.z);
      assert.equal(g.oldTownInteriorAt(hall.x, hall.z).id, hall.id);
      assert.equal(g.walkCanStand(hall.x + 3, hall.front), false, "Fenster ist keine Tür");
    }
  }
  assert.equal(g.oldTownInteriorAt(q.square.x, q.square.z), null);
});

test("Neonhain: Straßenschild, Adresssuche und begehbare Tür passen zusammen", () => {
  const g = runGameSandbox(),
    q = g.NEON_OLD_TOWN;
  g.parkedCars.length = g.trafficCars.length = g.eastTraffic.length = 0;
  const [market, ...halls] = g.oldTownAddresses();
  assert.equal(g.findDestinations("Ziegelmarkt 1")[0].id, market.id);
  for (const [i, door] of halls.entries()) {
    const hall = q.halls[i],
      plaque: number[] = [];
    g.renderAddressPlaque(plaque, hall.address, hall.x, 2.44, hall.front + 0.18);
    assert.ok(plaque.length > 40 * g.VERTEX_FLOATS, "Schild enthält Buchstaben aus 3D-Geometrie");
    assert.ok(plaque.every(Number.isFinite));
    const hit = g.findDestinations(hall.address)[0];
    const umlautless = hall.address.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    assert.equal(g.findDestinations(umlautless)[0].id, door.id);
    assert.equal(hit.id, hall.id);
    assert.equal(hit.x, hall.x);
    assert.equal(hit.z, door.z);
    const path = g.routeToPersonalDestination({ x: 744, z: -91.3 }, hit, "walk");
    assert.equal(path.at(-1), hit);
    assert.equal(
      g.routeToPersonalDestination({ x: 744, z: -91.3 }, hit).at(-1),
      g.NEON_OLD_TOWN_PARKING,
    );
    for (let i = 0; i < 20; i++) assert.ok(g.walkCanStand(hit.x, hit.z - i * 0.16));
  }
});

test("Neonhain: Fußweg nutzt echte Marktpassage, stufenfreie Route folgt stattdessen der Rampe", () => {
  const g = runGameSandbox();
  const start = { x: 779, z: -91.3 },
    market = g.oldTownAddresses()[0];
  const ordinary = g.oldTownFootLeg(start, "nC", false);
  const accessible = g.oldTownFootLeg(start, "nC", true);
  assert.deepEqual(Array.from(ordinary.types), ["steps"]);
  assert.ok(accessible.types.includes("ramp"));
  assert.ok(!accessible.types.includes("steps"));
  const distance = (pts: Array<{ x: number; z: number }>) =>
    pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - pts[i].x, p.z - pts[i].z), 0);
  assert.ok(distance(accessible.points) > distance(ordinary.points));
  const shortest = g.routeToPersonalDestination(start, market, "walk");
  const ramp = g.routeToPersonalDestination(start, market, "stepfree");
  const car = g.routeToPersonalDestination(start, market);
  assert.ok(g.oldTownWalkHeight(779, -104.5) > 0.27);
  assert.ok(g.oldTownWalkHeight(758, -104.5) > 0.18);
  assert.ok(
    g.colliders.some(
      (b) => b.vehicleOnly && b.x0 < 779 && b.x1 > 779 && b.z0 < -101.14 && b.z1 > -101.14,
    ),
  );
  assert.ok(g.walkCanStand(779, -101.14));
  assert.equal(shortest.at(-1), market);
  assert.equal(ramp.at(-1), market);
  assert.equal(car.at(-1), g.NEON_OLD_TOWN_PARKING);
});

test("Neonhain: Zwei Serienautos schaffen den Höhenring ohne Karosserieschaden", () => {
  const g = runGameSandbox();
  const terrain = g as unknown as {
    NEON_SCENIC_HILLS: { path: [number, number][]; view: { x: number; z: number } };
    scenicRoadPoint(segment: number, t: number): [number, number];
    scenicHillsHeight(x: number, z: number): number;
  };
  const course = terrain.NEON_SCENIC_HILLS;
  const samples = course.path
    .slice(1)
    .flatMap((_, i) => Array.from({ length: 16 }, (_, j) => terrain.scenicRoadPoint(i, j / 16)));
  samples.push(course.path.at(-1)!);
  assert.ok(terrain.scenicHillsHeight(course.view.x, course.view.z) > 9);
  assert.equal(terrain.scenicHillsHeight(808, -111), 0);
  for (let i = 1; i < samples.length; i++) {
    const [x, z] = samples[i],
      [a, b] = samples[i - 1];
    assert.ok(
      Math.abs(terrain.scenicHillsHeight(x, z) - terrain.scenicHillsHeight(a, b)) /
        Math.hypot(x - a, z - b) <
        0.42,
    );
    const solid = g.colliders.find(
      (p) => x >= p.x0 - 1.42 && x <= p.x1 + 1.42 && z >= p.z0 - 1.42 && z <= p.z1 + 1.42,
    );
    assert.ok(
      !solid,
      `Fahrspur blockiert bei ${x.toFixed(1)}, ${z.toFixed(1)}: ${JSON.stringify(solid)}`,
    );
  }
  g.trafficCars.length = g.parkedCars.length = g.eastTraffic.length = 0;
  let index = 1;
  for (const id of ["kaito", "lindenSedan"]) {
    g.state.phase = "paused";
    g.activateVehicle(id);
    const [x, z] = samples[0],
      [a, b] = samples[1];
    Object.assign(g.state, {
      x,
      z,
      vx: 0,
      vz: 0,
      speed: 0,
      heading: Math.atan2(a - x, b - z),
      damage: 0,
      phase: "running",
      onFoot: false,
      fuel: 100,
      steerSmooth: 0,
      missionLimit: null,
      weather: "clear",
    });
    index = 1;
    for (let frame = 0; frame < 11000 && index < samples.length; frame++) {
      const s = g.state,
        now = samples[index],
        next = samples[Math.min(samples.length - 1, index + 2)];
      if (Math.hypot(s.x - now[0], s.z - now[1]) < 2.1) {
        index++;
        if (index === samples.length) break;
      }
      const turn = Math.atan2(next[0] - s.x, next[1] - s.z) - s.heading;
      const angular = Math.atan2(Math.sin(turn), Math.cos(turn));
      Object.assign(s, { analogSteer: Math.max(-1, Math.min(1, angular * 1.65)) });
      s.input.gas = s.speed < 7.7;
      g.updateCar(0.03);
    }
    assert.equal(
      index,
      samples.length,
      `${id} bleibt an Messpunkt ${index}, bei ${g.state.x.toFixed(1)}, ${g.state.z.toFixed(1)}`,
    );
    assert.equal(g.state.damage, 0, `${id} beendet die Strecke ohne Schaden`);
  }
});

test("Neonhain: Marktleute antworten nur in Reichweite; Kiosk und Keramikstand sind auffindbar", () => {
  const g = runGameSandbox();
  const people = g as unknown as {
    NEON_OLD_TOWN_NEIGHBORS: Array<{
      id: string;
      name: string;
      x: number;
      z: number;
      replies: string[];
    }>;
    oldTownNeighborNear(x: number, z: number): { id: string } | null;
    speakOldTownNeighbor(): boolean;
  };
  Object.assign(g.state, { phase: "running", onFoot: true, x: 779, z: -91 });
  assert.equal(people.speakOldTownNeighbor(), false);
  for (const n of people.NEON_OLD_TOWN_NEIGHBORS) {
    assert.ok(g.walkCanStand(n.x, n.z + 0.95), n.name);
    assert.equal(people.oldTownNeighborNear(n.x, n.z + 0.95)?.id, n.id);
    Object.assign(g.state, { x: n.x, z: n.z + 0.95 });
    assert.equal(people.speakOldTownNeighbor(), true);
    assert.equal(people.speakOldTownNeighbor(), true);
    assert.equal(new Set(n.replies).size, 2);
  }
  g.state.onFoot = false;
  assert.equal(people.speakOldTownNeighbor(), false);
  assert.equal(g.findDestinations("Marktkiosk")[0]?.id, "brick-news");
  assert.equal(g.findDestinations("Keramikstand")[0]?.id, "brick-ceramic-stand");
});

test("Neonhain: Küstendorf Silberwiek ist von Straße und Bucht bis ins Café zugänglich", () => {
  const g = runGameSandbox();
  const village = g as unknown as {
    NEON_FISH_VILLAGE: { x: number; z: number; cafe: { x: number; z: number; front: number } };
    fishVillageWater(x: number, z: number, radius: number): boolean;
    FISH_VILLAGE_HOST: { x: number; z: number };
    speakOldTownNeighbor(): boolean;
  };
  const f = village.NEON_FISH_VILLAGE,
    cafe = f.cafe;
  g.parkedCars.length = g.trafficCars.length = g.eastTraffic.length = 0;
  for (let z = -20; z >= f.z; z -= 0.75) assert.ok(g.walkCanStand(f.x, z), `Zufahrt bei ${z} frei`);
  for (let z = f.z; z >= -195; z -= 0.4)
    assert.ok(g.walkCanStand(f.x, z), `Ufer und Steg bei ${z} frei`);
  for (let x = f.x; x >= cafe.x; x -= 0.5)
    assert.ok(g.walkCanStand(x, -153), `Caféweg bei ${x} frei`);
  for (let z = -153; z >= cafe.z; z -= 0.35)
    assert.ok(g.walkCanStand(cafe.x, z), `Cafétür bei ${z} frei`);
  const berth = g.NEON_LAUNCH_DOCKS[4];
  Object.assign(g.state, { phase: "running", onFoot: true, x: berth.walkX, z: berth.walkZ });
  assert.ok(g.useNorthLaunch());
  const craft = g.currentCruisePose();
  assert.equal(craft.index, 3);
  assert.ok(!village.fishVillageWater(f.x, -188, 1.9), "Pier ist keine Wasserfahrspur");
  for (let n = 0; n < 40; n++) assert.ok(g.stepNorthLaunch(craft, 1, 0, 0.05));
  assert.ok(craft.z < berth.z - 3.5);
  assert.equal(g.useNorthLaunch(), false, "In der Bucht nicht vom Boot aussteigen");
  for (let n = 0; n < 125 && Math.abs(craft.z - berth.z) > 1.3; n++)
    g.stepNorthLaunch(craft, -1, 0, 0.05);
  for (let n = 0; n < 60 && Math.abs(craft.speed) > 1.1; n++) g.stepNorthLaunch(craft, 0, 0, 0.05);
  assert.ok(g.useNorthLaunch(), "Anlegen vom Wasser zum selben Steg");
  assert.ok(g.walkCanStand(g.state.x, g.state.z));
  const host = village.FISH_VILLAGE_HOST;
  Object.assign(g.state, { x: host.x, z: host.z + 0.6 });
  assert.ok(village.speakOldTownNeighbor());
  assert.equal(g.findDestinations("Silberwieker Café")[0]?.id, "silver-cafe");
});

test("Neonhain: Ein Transit erreicht alle drei ausgeschilderten Güterhof-Ziele, ohne die Ware oder Hallen zu rammen", () => {
  const g = runGameSandbox();
  type Point = { x: number; z: number };
  type Bay = Point & { id: string; name: string };
  const yard = g as unknown as {
    NEON_FREIGHT_YARD: { entry: Point; cross: Point; stops: Bay[] };
    yardDriveLeg(stop: Bay): Point[];
    nearFreightBay(x: number, z: number): Bay | null;
  };
  const entry = yard.NEON_FREIGHT_YARD.entry;
  g.trafficCars.length = g.eastTraffic.length = g.parkedCars.length = 0;
  for (const stop of yard.NEON_FREIGHT_YARD.stops) {
    const from = { x: 1000, z: -4 };
    const planned = g.routeToPersonalDestination(from, stop, "fast");
    assert.equal(planned.at(-1), stop);
    assert.ok(planned.includes(yard.NEON_FREIGHT_YARD.cross));
    assert.equal(g.findDestinations(stop.name)[0]?.id, stop.id);
    const plan = yard
      .yardDriveLeg(stop)
      .filter((p, i, a) => i === 0 || p.x !== a[i - 1].x || p.z !== a[i - 1].z);
    const weave = plan.flatMap((p, i) =>
      i === 0 || i === plan.length - 1
        ? [p]
        : [
            { x: p.x + (plan[i - 1].x - p.x) * 0.14, z: p.z + (plan[i - 1].z - p.z) * 0.14 },
            { x: p.x + (plan[i + 1].x - p.x) * 0.2, z: p.z + (plan[i + 1].z - p.z) * 0.2 },
          ],
    );
    const route = weave.slice(1).flatMap((b, i) => {
      const a = weave[i],
        len = Math.max(2, Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 1.4));
      return Array.from({ length: len }, (_, j) => ({
        x: a.x + ((b.x - a.x) * j) / len,
        z: a.z + ((b.z - a.z) * j) / len,
      }));
    });
    route.push(weave.at(-1)!);
    g.state.phase = "paused";
    g.activateVehicle("transit");
    Object.assign(g.state, {
      x: entry.x,
      z: entry.z,
      heading: Math.PI,
      vx: 0,
      vz: 0,
      speed: 0,
      damage: 0,
      onFoot: false,
      phase: "running",
      fuel: 100,
      steerSmooth: 0,
      missionLimit: null,
      weather: "clear",
    });
    let next = 1;
    for (let i = 0; i < 8000 && next < route.length; i++) {
      const s = g.state,
        now = route[next];
      if (Math.hypot(now.x - s.x, now.z - s.z) < 2.05) next++;
      const p = route[Math.min(route.length - 1, next + 1)];
      const a = Math.atan2(p.x - s.x, p.z - s.z) - s.heading;
      const angular = Math.atan2(Math.sin(a), Math.cos(a));
      Object.assign(s, { analogSteer: Math.max(-1, Math.min(1, angular * 1.7)) });
      s.input.gas = s.speed < 6.7;
      g.updateCar(0.04);
    }
    assert.equal(
      next,
      route.length,
      `Zufahrt zu ${stop.name} beendet: ${g.state.x}, ${g.state.z}, ${next}`,
    );
    assert.equal(yard.nearFreightBay(g.state.x, g.state.z)?.id, stop.id);
    assert.equal(g.state.damage, 0);
  }
});

test("Neonhain: Drei Wander- und Rad-Runden sind beschildert, messbar und führen ohne versperrte Wege zurück", () => {
  const g = runGameSandbox();
  type Tour = { id: string; name: string; flag: string; path: Array<[number, number]> };
  const tours = g as unknown as { NEON_SHORT_TOURS: Tour[]; tourLength(t: Tour): number };
  g.trafficCars.length = g.parkedCars.length = g.eastTraffic.length = 0;
  assert.equal(tours.NEON_SHORT_TOURS.length, 3);
  const lengths = new Set();
  for (const t of tours.NEON_SHORT_TOURS) {
    const first = t.path[0],
      last = t.path.at(-1)!;
    assert.deepEqual(first, last);
    lengths.add(tours.tourLength(t));
    const query = t.flag.replace("RUNDE", "Runde");
    const place = g.findDestinations(query)[0];
    assert.equal(place?.id, t.id);
    assert.ok(place.name.endsWith(`${tours.tourLength(t)} m`));
    const start = { x: first[0], z: first[1] };
    const loop = g.routeToPersonalDestination(start, place, "walk");
    assert.equal(loop.length, t.path.length);
    assert.deepEqual(
      Array.from(loop, (p) => [p.x, p.z]),
      Array.from(t.path, (p) => [...p]),
    );
    for (let i = 1; i < loop.length; i++) {
      const a = loop[i - 1],
        b = loop[i];
      for (let j = 0; j <= 40; j++) {
        const f = j / 40,
          x = a.x + (b.x - a.x) * f,
          z = a.z + (b.z - a.z) * f;
        assert.ok(g.walkCanStand(x, z), `${t.flag} versperrt bei ${x},${z}`);
      }
    }
  }
  assert.equal(lengths.size, 3);
});

test("Neonhain: Drei Dachterrassen sind mit Aufzug, bewegbarer Kamera und sicherem Rückweg nutzbar", () => {
  const g = runGameSandbox();
  type Deck = {
    id: string;
    name: string;
    detail: string;
    x: number;
    z: number;
    y: number;
    w: number;
    d: number;
    doorX: number;
    doorZ: number;
  };
  const roof = g as unknown as {
    NEON_ROOF_DECKS: Deck[];
    useRoofLift(): boolean;
    stepRoofLift(dt: number): boolean;
    roofLiftHeight(): number;
    toggleRoofVehicle(): void;
  };
  assert.equal(roof.NEON_ROOF_DECKS.length, 3);
  assert.equal(new Set(roof.NEON_ROOF_DECKS.map((p) => p.detail)).size, 3);
  g.trafficCars.length = g.parkedCars.length = g.eastTraffic.length = 0;
  for (const p of roof.NEON_ROOF_DECKS) {
    assert.ok(g.walkCanStand(p.doorX, p.doorZ), p.name);
    Object.assign(g.state, { phase: "running", onFoot: true, x: p.doorX, z: p.doorZ });
    assert.ok(roof.useRoofLift(), p.name);
    assert.equal(
      roof.useRoofLift(),
      false,
      "Aufzug kann nicht während der Fahrt erneut ausgelöst werden",
    );
    roof.stepRoofLift(0.32);
    assert.ok(roof.roofLiftHeight() > 0 && roof.roofLiftHeight() < p.y);
    roof.stepRoofLift(0.52);
    assert.equal(roof.roofLiftHeight(), p.y);
    assert.ok(g.walkCanStand(p.x, p.z));
    assert.ok(!g.walkCanStand(p.x + p.w / 2, p.z), "Kein Schritt über das Geländer");
    assert.ok(g.walkingCameraGoal(p.x, p.z, 0).position[1] > p.y + 2);
    roof.toggleRoofVehicle();
    assert.ok(g.state.onFoot);
    Object.assign(g.state, { x: p.x, z: p.z });
    assert.ok(roof.useRoofLift());
    roof.stepRoofLift(0.85);
    assert.equal(roof.roofLiftHeight(), 0);
    assert.deepEqual([g.state.x, g.state.z], [p.doorX, p.doorZ]);
    assert.ok(g.walkCanStand(g.state.x, g.state.z));
    assert.ok(g.findDestinations(p.name).some((q) => q.id === p.id));
  }
});

test("Neonhain: Die Lindenbrücke führt in beiden Richtungen auf Fahrspuren; A1 bleibt eine andere Route", () => {
  const g = runGameSandbox();
  const g2 = g as unknown as {
    NEON_SECOND_BRIDGE: { z: number };
    secondBridgeLane(z: number, r: number): boolean;
  };
  const from = { x: 170, z: 50 },
    to = { x: 627, z: 111 };
  const a1 = g.routeToPersonalDestination(from, to, "short");
  const l2 = g.routeToPersonalDestination(from, to, "crossing");
  const back = g.routeToPersonalDestination(to, from, "crossing");
  const crossing = (pts: Array<{ x: number; z: number }>) =>
    pts.filter((p) => p.x > 207 && p.x < 510);
  assert.ok(crossing(a1).length > 0);
  assert.ok(crossing(a1).every((p) => Math.abs(p.z) < 13));
  assert.ok(
    crossing(l2).length >= 2 &&
      crossing(l2).every((p) => p.z > 50 && g2.secondBridgeLane(p.z, 1.3)),
  );
  assert.ok(
    crossing(back).length >= 2 &&
      crossing(back).every((p) => p.z < 50 && g2.secondBridgeLane(p.z, 1.3)),
  );
  g.trafficCars.length = g.parkedCars.length = g.eastTraffic.length = 0;
  for (const z of [46.85, 53.15]) {
    assert.ok(g.walkCanStand(207, z) && g.walkCanStand(510, z));
    assert.ok(!g.walkCanStand(230, z + 20) && !g.walkCanStand(340, z - 17));
    const east = z > 50,
      heading = east ? Math.PI / 2 : -Math.PI / 2;
    g.state.phase = "paused";
    g.activateVehicle("transit");
    Object.assign(g.state, {
      x: east ? 201 : 524,
      z,
      heading,
      vx: 0,
      vz: 0,
      speed: 0,
      damage: 0,
      onFoot: false,
      phase: "running",
      fuel: 100,
      steerSmooth: 0,
      analogSteer: 0,
      missionLimit: null,
      weather: "clear",
    });
    g.state.input.gas = true;
    for (let i = 0; i < 1400 && (east ? g.state.x < 525 : g.state.x > 199); i++) g.updateCar(0.04);
    assert.ok(
      east ? g.state.x >= 525 : g.state.x <= 199,
      `Brückenende muss erreichbar sein: ${g.state.x}, ${g.state.z}`,
    );
    assert.equal(g.state.damage, 0);
  }
  assert.equal(g.findDestinations("Lindenbrücke L2 Ostabfahrt")[0]?.id, "lindenbruecke-east");
});

test("Neonhain: Zwei Küchenfenster geben die Bestellung erst vor Ort aus, jede Lieferung belohnt nur einmal", () => {
  const g = runGameSandbox();
  type Point = { x: number; z: number; id: string };
  const k = g as unknown as {
    NEON_KITCHEN_ROUTES: Record<string, { pickup: Point; drop: Point }>;
    startKitchenJob(id: string): boolean;
    kitchenJobTarget(): Point | null;
    useKitchenAction(): boolean;
  };
  Object.assign(g.state, { phase: "running", onFoot: true, x: 0, z: 0 });
  assert.equal(k.startKitchenJob("ungueltig"), false);
  g.trafficCars.length = g.parkedCars.length = g.eastTraffic.length = 0;
  for (const [id, m] of Object.entries(k.NEON_KITCHEN_ROUTES)) {
    assert.ok(g.walkCanStand(m.pickup.x, m.pickup.z), id + " Abholfenster");
    assert.ok(g.walkCanStand(m.drop.x, m.drop.z), id + " Übergabe");
    assert.ok(k.startKitchenJob(id));
    assert.equal(k.startKitchenJob(id), false);
    Object.assign(g.state, { onFoot: true, x: m.drop.x, z: m.drop.z });
    assert.equal(k.useKitchenAction(), false);
    assert.equal(k.kitchenJobTarget()?.id, m.pickup.id);
    Object.assign(g.state, { onFoot: false, x: m.pickup.x, z: m.pickup.z });
    assert.equal(k.useKitchenAction(), false);
    g.state.onFoot = true;
    assert.ok(k.useKitchenAction());
    assert.equal(k.kitchenJobTarget()?.id, m.drop.id);
    assert.equal(k.useKitchenAction(), false);
    const before = g.state.score;
    Object.assign(g.state, { x: m.drop.x, z: m.drop.z });
    assert.ok(k.useKitchenAction());
    assert.equal(g.state.score, before + 60);
    assert.equal(k.useKitchenAction(), false);
    assert.equal(g.state.score, before + 60);
  }
});

test("Neonhain: Zwei Hafenfrachten brauchen Transit und passenden Frachtplatz, keine Doppelbuchung", () => {
  const g = runGameSandbox();
  type Point = { id: string; name: string; x: number; z: number };
  const f = g as unknown as {
    NEON_PORT_FREIGHT: Record<string, { port: string }>;
    NEON_FREIGHT_PORTS: Record<string, Point>;
    portFreightTarget(): Point | null;
    startPortFreight(id: string): boolean;
    freightAction(): string | null;
    usePortFreight(): boolean;
  };
  Object.assign(g.state, { phase: "running", onFoot: false, speed: 0 });
  assert.equal(f.startPortFreight("unbekannt"), false);
  for (const [id, order] of Object.entries(f.NEON_PORT_FREIGHT)) {
    assert.ok(f.startPortFreight(id));
    const pickup = f.portFreightTarget()!;
    const place = f.NEON_FREIGHT_PORTS[order.port];
    const wrong = Object.values(f.NEON_FREIGHT_PORTS).find((p) => p !== place)!;
    for (const p of [pickup, place, wrong]) {
      const collision = g.colliders.find(
        (b) => p.x - 1.1 < b.x1 && p.x + 1.1 > b.x0 && p.z - 2.12 < b.z1 && p.z + 2.12 > b.z0,
      );
      assert.ok(!collision, p.name + " hat einen nutzbaren Stellplatz");
    }
    const before = g.state.score;
    Object.assign(g.state, { x: pickup.x, z: pickup.z, speed: 0, carId: "kaito" });
    assert.equal(f.freightAction(), "van-required");
    assert.equal(f.usePortFreight(), false);
    Object.assign(g.state, { carId: "transit", speed: 2.1 });
    assert.equal(f.usePortFreight(), false);
    g.state.speed = 0;
    assert.ok(f.usePortFreight());
    assert.equal(f.portFreightTarget()?.id, place.id);
    Object.assign(g.state, { x: wrong.x, z: wrong.z });
    assert.equal(f.freightAction(), "wrong-port");
    assert.equal(f.usePortFreight(), false);
    assert.equal(g.state.score, before);
    Object.assign(g.state, { x: place.x, z: place.z });
    assert.ok(f.usePortFreight());
    assert.equal(g.state.score, before + 80);
    assert.equal(f.usePortFreight(), false);
    assert.equal(g.state.score, before + 80);
  }
});

test("Neonhain: Museumsrundgang hat drei erreichbare Texte und keine Abhängigkeit von Ton", () => {
  const g = runGameSandbox();
  type Piece = { id: string; name: string; text: string; x: number; z: number };
  const m = g as unknown as {
    NEON_MUSEUM_OBJECTS: Piece[];
    seenMuseumPieces: Set<string>;
    nearbyMuseumPiece(x: number, z: number): Piece | null;
    setNextMuseumTarget(): boolean;
    readMuseumPiece(): boolean;
    hearMuseumPiece(): boolean;
    updateOldTownHud(): void;
  };
  Object.assign(g.state, { phase: "running", onFoot: true, x: 779, z: -91 });
  assert.equal(m.readMuseumPiece(), false);
  assert.equal(m.NEON_MUSEUM_OBJECTS.length, 3);
  assert.equal(m.setNextMuseumTarget(), true);
  assert.equal(
    m.hearMuseumPiece(),
    false,
    "In einer Umgebung ohne Offline-Stimme wird kein Dienst verwendet",
  );
  for (const [i, p] of m.NEON_MUSEUM_OBJECTS.entries()) {
    assert.ok(g.walkCanStand(p.x, p.z), p.name + " kann zu Fuß erreicht werden");
    const result = g.findDestinations(p.name).find((q) => q.id === p.id)!;
    assert.ok(result);
    assert.ok(g.routeToPersonalDestination({ x: 779, z: -91 }, result, "walk").length > 3);
    Object.assign(g.state, { x: p.x, z: p.z });
    m.updateOldTownHud();
    assert.equal(m.nearbyMuseumPiece(p.x, p.z)?.id, p.id);
    assert.ok(p.text.length > 50);
    assert.ok(m.readMuseumPiece());
    assert.ok(m.readMuseumPiece());
    assert.equal(m.seenMuseumPieces.size, i + 1);
    assert.equal(m.setNextMuseumTarget(), i < 2);
  }
  Object.assign(g.state, { x: 779, z: -91 });
  m.updateOldTownHud();
  assert.equal(m.readMuseumPiece(), false);
});

test("Neonhain: Drei Stadtkapitel verzweigen in unterschiedliche Aufgaben und kommen wieder bei Nele an", () => {
  const finals = [];
  for (const branch of ["market", "coast"]) {
    const g = runGameSandbox();
    type Goal = { id: string; name: string; x: number; z: number; finish?: string };
    const c = g as unknown as {
      NEON_CITY_CHAPTERS: Record<string, Goal>;
      startCityChapters(): boolean;
      chooseCityChapter(id: string): boolean;
      cityChapterTarget(): Goal | null;
      useCityChapterAction(): boolean;
    };
    Object.assign(g.state, { phase: "running", onFoot: true, x: 779, z: -91 });
    assert.ok(c.startCityChapters());
    assert.equal(c.chooseCityChapter(branch), false, "Erst das Briefing");
    assert.equal(c.useCityChapterAction(), false);
    const ne = c.cityChapterTarget()!;
    assert.ok(g.walkCanStand(ne.x, ne.z));
    Object.assign(g.state, { x: ne.x, z: ne.z });
    assert.ok(c.useCityChapterAction());
    assert.equal(c.chooseCityChapter("unbekannt"), false);
    assert.ok(c.chooseCityChapter(branch));
    const stage = c.cityChapterTarget()!;
    assert.equal(stage, c.NEON_CITY_CHAPTERS[branch]);
    assert.ok(g.walkCanStand(stage.x, stage.z));
    assert.equal(c.chooseCityChapter(branch === "market" ? "coast" : "market"), false);
    assert.equal(c.useCityChapterAction(), false);
    Object.assign(g.state, { x: stage.x, z: stage.z });
    assert.ok(c.useCityChapterAction());
    assert.equal(c.cityChapterTarget(), ne);
    Object.assign(g.state, { x: ne.x, z: ne.z });
    const score = g.state.score;
    assert.ok(c.useCityChapterAction());
    assert.equal(g.state.score, score + 100);
    assert.equal(c.useCityChapterAction(), false);
    assert.equal(c.cityChapterTarget(), null);
    finals.push([stage.id, stage.finish]);
  }
  assert.notDeepEqual(finals[0], finals[1]);
});

test("Neonhain: Sturmfahrt nimmt eine Passagierin auf, zählt nur den sicheren Korridor und setzt sie am Café ab", () => {
  const g = runGameSandbox();
  type Point = { id: string; x: number; z: number };
  const f = g as unknown as {
    NEON_STORM_RIDE: { pickup: Point; gates: Point[]; drop: Point };
    startStormRide(): boolean;
    stormRideTarget(): Point | null;
    stormRideAction(): string | null;
    stepStormRide(): boolean;
    useStormRide(): boolean;
  };
  Object.assign(g.state, { phase: "running", onFoot: false, speed: 0, weather: "clear" });
  assert.ok(f.startStormRide());
  assert.equal(g.state.weather, "rain");
  const { pickup, gates, drop } = f.NEON_STORM_RIDE;
  for (const p of [pickup, ...gates, drop]) {
    const obstacle = g.colliders.find(
      (b) => p.x - 1.1 < b.x1 && p.x + 1.1 > b.x0 && p.z - 2.12 < b.z1 && p.z + 2.12 > b.z0,
    );
    assert.ok(!obstacle, p.id + " ist mit dem Auto erreichbar");
  }
  Object.assign(g.state, { x: pickup.x, z: pickup.z, speed: 3.1 });
  assert.equal(f.useStormRide(), false);
  g.state.speed = 0;
  assert.ok(f.useStormRide());
  Object.assign(g.state, { x: drop.x, z: drop.z });
  assert.equal(f.stormRideAction(), "return-to-route");
  assert.equal(f.useStormRide(), false);
  Object.assign(g.state, { x: gates[0].x, z: gates[0].z });
  assert.ok(f.stepStormRide());
  assert.equal(f.stormRideTarget(), gates[1]);
  Object.assign(g.state, { x: 1125, z: -160 });
  assert.equal(f.stepStormRide(), false);
  assert.equal(f.stormRideTarget(), gates[0]);
  for (const p of gates) {
    Object.assign(g.state, { x: p.x, z: p.z });
    assert.ok(f.stepStormRide());
  }
  const score = g.state.score;
  Object.assign(g.state, { x: drop.x, z: drop.z });
  assert.ok(f.useStormRide());
  assert.equal(g.state.score, score + 90);
  assert.equal(g.state.weather, "clear");
  assert.equal(f.useStormRide(), false);
});

test("Neonhain: Missionsplan respektiert Fahrzeug, Tageszeit und Routenwahl, Rücksetzen stoppt den Auftrag nicht", () => {
  const g = runGameSandbox();
  type Plan = { job: string; car: string; route: string; time: string };
  const m = g as unknown as {
    normalizeMissionPlan(p: Plan): Plan | null;
    updateMissionPlan(p: Plan): boolean;
    missionPlanHoldReason(p: Plan, car: string, t: number, onFoot: boolean): string;
    resetMissionPlan(): Plan;
    activateMissionPlan(): boolean;
    missionPlanCurrentRoute(): string;
    portFreightTarget(): { id: string } | null;
  };
  const fruit = { job: "fruit", route: "crossing", car: "transit", time: "night" };
  assert.equal(m.normalizeMissionPlan({ ...fruit, route: "unbekannt" }), null);
  assert.match(
    m.missionPlanHoldReason({ ...fruit, car: "kaito" }, "kaito", 0.85, false),
    /Transit/,
  );
  assert.match(m.missionPlanHoldReason(fruit, "kaito", 0.85, false), /Fahrzeug/);
  assert.match(m.missionPlanHoldReason(fruit, "transit", 0.45, false), /19:00/);
  assert.match(m.missionPlanHoldReason(fruit, "transit", 0.85, true), /Fahrzeug/);
  Object.assign(g.state, {
    phase: "running",
    onFoot: false,
    carId: "transit",
    timeOfDay: 0.45,
    speed: 0,
  });
  assert.ok(m.updateMissionPlan(fruit));
  assert.equal(m.activateMissionPlan(), false);
  assert.equal(m.portFreightTarget(), null);
  g.state.timeOfDay = 0.85;
  assert.ok(m.activateMissionPlan());
  assert.equal(m.missionPlanCurrentRoute(), "crossing");
  const started = m.portFreightTarget();
  assert.ok(started);
  assert.equal(m.resetMissionPlan().route, "short");
  assert.equal(m.portFreightTarget(), started);
});

test("Neonhain: Pannenwagen folgt nur nach dem Anhängen und wird nur in der Reparaturbucht abgestellt", () => {
  const g = runGameSandbox();
  type Point = { x: number; z: number };
  const t = g as unknown as {
    NEON_RECOVERY: { pickup: Point; drop: Point };
    startRecoveryJob(): boolean;
    useRecoveryAction(): boolean;
    stepRecoveryTow(dt: number): boolean;
    getRecoveryJob(): Point & { stage: string };
  };
  Object.assign(g.state, {
    phase: "running",
    onFoot: false,
    carId: "kaito",
    heading: Math.PI,
    speed: 0,
    x: 934,
    z: -74.7,
  });
  assert.ok(t.startRecoveryJob());
  const z = t.getRecoveryJob().z;
  assert.equal(t.stepRecoveryTow(0.1), false);
  assert.equal(t.useRecoveryAction(), false);
  assert.equal(t.getRecoveryJob().z, z);
  g.state.carId = "transit";
  assert.ok(t.useRecoveryAction());
  assert.equal(t.useRecoveryAction(), false);
  Object.assign(g.state, { x: 911, z: -124 });
  assert.equal(t.stepRecoveryTow(0.1), false, "Keine Teleportation zum falschen Ziel");
  assert.equal(t.useRecoveryAction(), false);
  Object.assign(g.state, { x: 934, z: -74.7 });
  for (let i = 0; i < 210; i++) {
    g.state.z -= 0.25;
    t.stepRecoveryTow(0.05);
  }
  g.state.speed = 0;
  assert.ok(
    Math.hypot(
      t.getRecoveryJob().x - t.NEON_RECOVERY.drop.x,
      t.getRecoveryJob().z - t.NEON_RECOVERY.drop.z,
    ) < 3.15,
  );
  const score = g.state.score;
  assert.ok(t.useRecoveryAction());
  assert.equal(t.getRecoveryJob().stage, "done");
  assert.equal(g.state.score, score + 85);
  assert.equal(t.useRecoveryAction(), false);
});

test("Neonhain: Gästerundfahrt bietet drei Untertitel, und Überspringen zählt nicht als Besuch", () => {
  const g = runGameSandbox();
  type Scene = { id: string; name: string; text: string; x: number; z: number };
  const r = g as unknown as {
    NEON_GUEST_SCENES: Scene[];
    startGuestDrive(): boolean;
    guestTarget(): Scene | null;
    advanceGuestDrive(skip?: boolean): boolean;
    hearGuestScene(): boolean;
    getGuestDrive(): { index: number; visited: string[]; skipped: string[] };
  };
  Object.assign(g.state, { phase: "running", onFoot: false, x: 0, z: 0 });
  assert.equal(r.NEON_GUEST_SCENES.length, 3);
  assert.ok(r.NEON_GUEST_SCENES.every((x) => x.text.length > 50));
  assert.ok(r.startGuestDrive());
  assert.equal(r.advanceGuestDrive(), false);
  const a = r.guestTarget()!;
  Object.assign(g.state, { x: a.x, z: a.z });
  assert.equal(r.hearGuestScene(), false, "Ohne Offline-Stimme bleiben die Untertitel benutzbar");
  assert.ok(r.advanceGuestDrive());
  const b = r.guestTarget()!;
  assert.ok(r.advanceGuestDrive(true));
  const c = r.guestTarget()!;
  Object.assign(g.state, { x: c.x, z: c.z });
  assert.ok(r.advanceGuestDrive());
  assert.equal(r.guestTarget(), null);
  assert.deepEqual(Array.from(r.getGuestDrive().visited), [a.id, c.id]);
  assert.deepEqual(Array.from(r.getGuestDrive().skipped), [b.id]);
  assert.equal(r.advanceGuestDrive(), false);
});

test("Neonhain: Pegelwache sperrt nur vorübergehend, Umweg hält Werkstatt und Pegel begehbar", () => {
  const g = runGameSandbox();
  type Point = { id?: string; x: number; z: number };
  const u = g as unknown as {
    NEON_FLOOD_WATCH: { target: Point; duration: number; entry: Point };
    startFloodWatch(): boolean;
    floodClosureAt(x: number, z: number): boolean;
    stepFloodWatch(dt: number): boolean;
    finishFloodWatch(): boolean;
  };
  Object.assign(g.state, { phase: "running", onFoot: true, x: 934, z: -104, speed: 0 });
  assert.equal(u.startFloodWatch(), false, "Spieler wird nicht in der Sperre eingeschlossen");
  const e = u.NEON_FLOOD_WATCH.entry,
    t = u.NEON_FLOOD_WATCH.target;
  Object.assign(g.state, { x: e.x, z: e.z });
  assert.ok(u.startFloodWatch());
  assert.equal(g.walkCanStand(934, -105), false);
  assert.ok(u.floodClosureAt(934, -105));
  const route = g.routeToPersonalDestination(e, t, "short");
  assert.ok(route.some((p) => p.x === 958));
  g.trafficCars.length = g.parkedCars.length = g.eastTraffic.length = 0;
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1],
      b = route[i];
    for (let n = 0; n <= 20; n++) {
      const w = n / 20,
        x = a.x + (b.x - a.x) * w,
        z = a.z + (b.z - a.z) * w;
      assert.ok(g.walkCanStand(x, z), `Umweg frei an ${x},${z}`);
    }
  }
  assert.equal(u.finishFloodWatch(), false);
  Object.assign(g.state, {
    x: 934,
    z: -100,
    onFoot: false,
    heading: Math.PI,
    vx: 0,
    vz: -11,
    speed: 11,
  });
  for (let i = 0; i < 30; i++) g.updateCar(0.04);
  assert.ok(g.state.z >= -103, "Fahrzeuge bleiben vor der sichtbaren Sperre");
  Object.assign(g.state, { x: t.x, z: t.z, onFoot: true, speed: 0 });
  assert.ok(u.finishFloodWatch());
  assert.equal(u.floodClosureAt(934, -105), false);
  assert.equal(u.finishFloodWatch(), false);
  Object.assign(g.state, { x: e.x, z: e.z });
  assert.ok(u.startFloodWatch());
  assert.equal(u.stepFloodWatch(u.NEON_FLOOD_WATCH.duration + 0.1), false);
  assert.ok(g.walkCanStand(934, -105));
});

test("Neonhain: Einzelrad-Federung federt versetzte Kanten aus und beruhigt sich wieder", () => {
  const g = runGameSandbox();
  type Pose = { contacts: number[]; height: number; roll: number; pitch: number };
  type Spring = { offset: number[]; rate: number[]; body: number; shock: number };
  const u = g as unknown as {
    terrainPose(x: number, z: number, r: number): Pose;
    makeWheelTravel(): Spring;
    integrateWheelTravel(f: Spring, p: Pose, id: string, dt: number): Spring;
    wheelHeightTravel(sign: number, axle: number): number;
  };
  const road = u.terrainPose(0, 0, 0);
  assert.ok(road.contacts.every((v) => Number.isFinite(v)));
  const edge = {
    contacts: [0.28, 0, 0, 0],
    height: 0.07,
    roll: Math.atan(-0.28 / 3.64),
    pitch: Math.atan(-0.28 / 5.24),
  };
  const sport = u.makeWheelTravel(),
    soft = u.makeWheelTravel();
  for (let i = 0; i < 42; i++) {
    u.integrateWheelTravel(sport, edge, "porsche911", 0.016);
    u.integrateWheelTravel(soft, edge, "transit", 0.016);
  }
  assert.ok(soft.offset[0] > 0.06);
  assert.ok(soft.offset[1] < -0.06);
  assert.ok(sport.offset.every((v) => Math.abs(v) <= 0.095));
  const rough = { ...edge, contacts: [0.58, 0, 0, 0.58], height: 0.29, roll: 0, pitch: 0 };
  for (let i = 0; i < 85; i++) {
    u.integrateWheelTravel(sport, rough, "porsche911", 0.016);
    u.integrateWheelTravel(soft, rough, "transit", 0.016);
  }
  assert.ok(Math.abs(soft.offset[0]) > Math.abs(sport.offset[0]) + 0.07);
  assert.ok(soft.offset.every((v) => Math.abs(v) <= 0.195));
  for (let i = 0; i < 120; i++)
    u.integrateWheelTravel(
      soft,
      { contacts: [0, 0, 0, 0], height: 0, roll: 0, pitch: 0 },
      "transit",
      0.016,
    );
  assert.ok(soft.offset.every((v) => Math.abs(v) < 0.003));
  assert.ok(Math.abs(soft.body) < 0.004);
});

test("Neonhain: Front-, Heck- und Allrad unterscheiden sich auf demselben trockenen und nassen Testbogen", () => {
  const g = runGameSandbox();
  const d = g as unknown as {
    drivetrainClass(id: string): string;
    drivetrainResponse(
      id: string,
      wet: number,
      throttle: number,
      steer: number,
      speed: number,
    ): { drive: number; turnGrip: number; yaw: number; label: string };
  };
  const vehicles = ["lindenSedan", "comet", "kammSUV"];
  assert.deepEqual(vehicles.map(d.drivetrainClass), ["front", "rear", "all"]);
  const curve = vehicles.map((id) => ({
    dry: d.drivetrainResponse(id, 0, 1, 0.75, 12),
    wet: d.drivetrainResponse(id, 1, 1, 0.75, 12),
  }));
  assert.ok(curve[0].wet.turnGrip < curve[1].wet.turnGrip);
  assert.ok(curve[1].wet.yaw > curve[2].wet.yaw);
  assert.ok(curve[2].wet.drive > curve[0].wet.drive && curve[2].wet.drive > curve[1].wet.drive);
  g.colliders.length = g.trafficCars.length = g.parkedCars.length = g.eastTraffic.length = 0;
  const speed = (id: string, wet: boolean) => {
    g.state.phase = "paused";
    g.activateVehicle(id);
    Object.assign(g.state, {
      phase: "running",
      x: 0,
      z: 0,
      heading: 0,
      steerSmooth: 0,
      analogSteer: 0.45,
      vx: 0,
      vz: 0,
      speed: 0,
      onFoot: false,
      fuel: 100,
      weather: wet ? "rain" : "clear",
      weatherClock: 0,
      missionLimit: null,
    });
    g.state.input.gas = true;
    for (let i = 0; i < 22; i++) g.updateCar(0.025);
    return g.state.speed;
  };
  const ratios = vehicles.map((id) => speed(id, true) / speed(id, false));
  assert.ok(ratios[2] > ratios[0] + 0.065 && ratios[0] > ratios[1] + 0.03, JSON.stringify(ratios));
});

test("Neonhain: Traktions- und Stabilitätshilfe ist umschaltbar und dämpft denselben nassen Testbogen", () => {
  const g = runGameSandbox();
  const a = g as unknown as {
    changeDriveAssist(mode: string): boolean;
    driveAssistCurrent(): string;
    assistResponse(
      mode: string,
      speed: number,
      wet: boolean,
      slip: number,
      turn: number,
      gas: boolean,
    ): { power: number; yaw: number; grip: number };
  };
  assert.equal(a.driveAssistCurrent(), "standard");
  assert.equal(a.changeDriveAssist("foobar"), false);
  const off = a.assistResponse("off", 18, true, 5, 0.9, true),
    stable = a.assistResponse("stable", 18, true, 5, 0.9, true);
  assert.ok(off.yaw > 1 && stable.yaw < 1 && stable.power < off.power && stable.grip > off.grip);
  g.colliders.length = g.trafficCars.length = g.parkedCars.length = g.eastTraffic.length = 0;
  const corner = (mode: string) => {
    const s = g.state;
    s.phase = "paused";
    g.activateVehicle("comet");
    assert.ok(a.changeDriveAssist(mode));
    Object.assign(s, {
      phase: "running",
      x: 0,
      z: 0,
      heading: 0,
      steerSmooth: 0,
      analogSteer: 0.89,
      vx: 4,
      vz: 12,
      speed: 12.65,
      onFoot: false,
      fuel: 100,
      weather: "rain",
      weatherClock: 0,
      missionLimit: null,
    });
    s.input.gas = true;
    for (let i = 0; i < 34; i++) g.updateCar(0.025);
    return { heading: Math.abs(s.heading), speed: s.speed };
  };
  const hard = corner("off"),
    calm = corner("stable");
  assert.ok(hard.heading > calm.heading + 0.08, JSON.stringify({ hard, calm }));
  assert.ok(hard.speed > calm.speed);
  assert.equal(a.driveAssistCurrent(), "stable");
});

test("Neonhain: Straße, Gelände und Regen haben sichtbare Profile und messbaren Untergrund-Grip", () => {
  const g = runGameSandbox();
  const t = g as unknown as {
    chooseTireProfile(id: string, key: string): boolean;
    activeTireProfile(id: string): string;
    tireMarkArrays(key: string, sign: number): number[];
    tireSurfaceResponse(key: string, wet: boolean, grass: number): { grip: number; drive: number };
  };
  assert.equal(t.chooseTireProfile("kaito", "falsch"), false);
  assert.equal(t.chooseTireProfile("unbekannt", "trail"), false);
  assert.ok(t.chooseTireProfile("kaito", "trail"));
  assert.equal(t.activeTireProfile("kaito"), "trail");
  assert.equal(t.activeTireProfile("transit"), "road");
  const mark = ["road", "trail", "rain"].map((key) => t.tireMarkArrays(key, 1));
  assert.equal(new Set(mark.map((m) => m.length)).size, 3);
  assert.ok(mark.every((m) => m.every(Number.isFinite)));
  assert.ok(
    t.tireSurfaceResponse("road", false, 0).grip > t.tireSurfaceResponse("trail", false, 0).grip,
  );
  assert.ok(
    t.tireSurfaceResponse("trail", false, 1).grip > t.tireSurfaceResponse("road", false, 1).grip,
  );
  assert.ok(
    t.tireSurfaceResponse("rain", true, 0).grip > t.tireSurfaceResponse("road", true, 0).grip,
  );
  g.colliders.length = g.trafficCars.length = g.parkedCars.length = g.eastTraffic.length = 0;
  const speed = (key: string, weather: string, x: number, z: number) => {
    const s = g.state;
    s.phase = "paused";
    g.activateVehicle("kaito");
    assert.ok(t.chooseTireProfile("kaito", key));
    Object.assign(s, {
      phase: "running",
      x,
      z,
      heading: 0,
      steerSmooth: 0,
      analogSteer: 0,
      vx: 0,
      vz: 0,
      speed: 0,
      onFoot: false,
      fuel: 100,
      weather,
      weatherClock: 0,
      missionLimit: null,
    });
    s.input.gas = true;
    for (let i = 0; i < 16; i++) g.updateCar(0.025);
    return s.speed;
  };
  const park = [...g.parkPatches.values()][0];
  assert.ok(speed("rain", "rain", 0, 0) > speed("road", "rain", 0, 0) * 1.025);
  assert.ok(
    speed("trail", "clear", park.cx, park.cz) > speed("road", "clear", park.cx, park.cz) * 1.015,
  );
  assert.ok(t.chooseTireProfile("kaito", "road"));
  assert.equal(t.activeTireProfile("kaito"), "road");
});

test("Neonhain: Ein seitlicher Treffer verformt nur die Trefferseite, Reparatur stellt die Karosserie wieder her", () => {
  const g = runGameSandbox();
  const v = g as unknown as {
    vehicleWear(d: number, b: number): number[];
    registerWearSide(x: number, z: number, r: number, a: number): number;
    getWearBias(): number;
  };
  assert.deepEqual(Array.from(v.vehicleWear(0, 0)), [0, 0]);
  const b = v.registerWearSide(1, 0, 0, 20);
  assert.ok(b < -0.5);
  g.applyImpactDamage(40);
  const values = v.vehicleWear(g.state.damage, b);
  assert.ok(values[0] > values[1] + 0.2);
  assert.ok(values.every((x) => x >= 0 && x <= 1));
  assert.match(html, /dented\.x -= sign\(aPos\.x\)\*sideWear/);
  const workshop = g.CITY_PLACES.find((p) => p.kind === "workshop")!;
  Object.assign(g.state, {
    phase: "running",
    x: workshop.x,
    z: workshop.z,
    repairTime: 0.06,
    speed: 0,
    onFoot: false,
  });
  assert.ok(g.updateWorkshop(0.1));
  assert.equal(v.getWearBias(), 0);
  assert.deepEqual(Array.from(v.vehicleWear(g.state.damage, v.getWearBias())), [0, 0]);
});

test("Neonhain: Stadtrad und E-Bike passieren den schmalen Rampenradweg, ein Auto nicht", () => {
  const g = runGameSandbox();
  const b = g as unknown as {
    NEON_BIKE_RACKS: Array<{ id: string; x: number; z: number }>;
    isNeonBike(id: string): boolean;
    buildBikeModel(id: string, color: string, wheels: boolean): number[];
  };
  assert.equal(b.NEON_BIKE_RACKS.length, 2);
  assert.ok(b.isNeonBike("cityBike") && b.isNeonBike("shoreEBike") && !b.isNeonBike("kaito"));
  assert.notEqual(
    b.buildBikeModel("cityBike", "#999f76", true).length,
    b.buildBikeModel("shoreEBike", "#588f8f", true).length,
  );
  g.trafficCars.length = g.parkedCars.length = g.eastTraffic.length = 0;
  const ride = (id: string, x: number) => {
    const s = g.state;
    s.phase = "paused";
    g.activateVehicle(id);
    Object.assign(s, {
      phase: "running",
      x,
      z: -96,
      heading: Math.PI,
      vx: 0,
      vz: 0,
      speed: 0,
      damage: 0,
      onFoot: false,
      fuel: 100,
      weather: "clear",
      weatherClock: 0,
      missionLimit: null,
      steerSmooth: 0,
      analogSteer: 0,
    });
    s.input.gas = true;
    for (let i = 0; i < 80; i++) g.updateCar(0.04);
    return { z: s.z, speed: s.speed, damage: s.damage };
  };
  assert.ok(ride("cityBike", 758).z < -107);
  assert.ok(ride("shoreEBike", 800).z < -108);
  assert.ok(ride("kaito", 758).z > -101);
  assert.ok(ride("cityBike", 779).z > -102, "Die mittlere Treppe ist kein Radweg");
  assert.ok(ride("shoreEBike", 950).speed > ride("cityBike", 950).speed);
});

test("Neonhain: Transporter, Bus und Camper haben verschiedene Abmessungen, Wenderadien und Kamerahöhen", () => {
  const g = runGameSandbox();
  const u = g as unknown as {
    utilityDriveShape(id: string): { hl: number; hw: number; axle: number; cameraLift: number };
    buildLongUtility(id: string, color: string, withWheels: boolean): number[];
  };
  const names = ["transit", "lindenBus", "coastCamper"],
    shapes = names.map(u.utilityDriveShape);
  assert.ok(shapes[1].hl > shapes[2].hl && shapes[2].hl > shapes[0].hl);
  assert.ok(shapes[2].hw > shapes[1].hw && shapes[1].hw > shapes[0].hw);
  assert.equal(new Set(shapes.map((s) => s.cameraLift)).size, 3);
  assert.notEqual(
    u.buildLongUtility("lindenBus", "#568d88", true).length,
    u.buildLongUtility("coastCamper", "#b28b6e", true).length,
  );
  g.colliders.length = g.trafficCars.length = g.parkedCars.length = g.eastTraffic.length = 0;
  const headings = names.map((id) => {
    const s = g.state;
    s.phase = "paused";
    g.activateVehicle(id);
    Object.assign(s, {
      phase: "running",
      x: 0,
      z: 0,
      heading: 0,
      steerSmooth: 0,
      analogSteer: 0.79,
      vx: 0,
      vz: 9,
      speed: 9,
      onFoot: false,
      fuel: 100,
      weather: "clear",
      weatherClock: 0,
      missionLimit: null,
    });
    for (let i = 0; i < 32; i++) g.updateCar(0.024);
    return s.heading;
  });
  assert.ok(headings[0] > headings[2] && headings[2] > headings[1], JSON.stringify(headings));
});

test("Neonhain: Cockpits für Sportwagen, Transporter und Bus sind unterschiedlich und lassen sich abschalten", () => {
  const g = runGameSandbox();
  const c = g as unknown as {
    cockpitProfile(id: string): string;
    cockpitInteriorArrays(k: string): number[];
    cockpitCameraGoal(
      x: number,
      z: number,
      r: number,
      id: string,
    ): { position: number[]; fov: number };
    changeCockpit(m: string): boolean;
    cockpitViewAllowed(): boolean;
  };
  const ids = ["comet", "transit", "lindenBus"],
    views = ids.map((id) => c.cockpitCameraGoal(0, 0, 0, id));
  assert.deepEqual(ids.map(c.cockpitProfile), ["sport", "van", "bus"]);
  assert.ok(
    views[0].position[1] < views[1].position[1] && views[1].position[1] < views[2].position[1],
  );
  assert.ok(views[0].fov < views[1].fov && views[1].fov < views[2].fov);
  for (const id of ids)
    assert.ok(c.cockpitInteriorArrays(c.cockpitProfile(id)).every(Number.isFinite));
  Object.assign(g.state, { phase: "running", onFoot: false, carId: "comet" });
  assert.ok(c.changeCockpit("seat"));
  assert.ok(c.cockpitViewAllowed());
  g.state.onFoot = true;
  assert.equal(c.cockpitViewAllowed(), false);
  Object.assign(g.state, { onFoot: false, carId: "cityBike" });
  assert.equal(c.cockpitViewAllowed(), false);
  g.state.carId = "lindenBus";
  assert.ok(c.cockpitViewAllowed());
  assert.ok(c.changeCockpit("chase"));
  assert.equal(c.cockpitViewAllowed(), false);
});

test("Neonhain: Fahrschule prüft Slalom, enge Linie und vollständigen Stopp getrennt", () => {
  const g = runGameSandbox();
  const s = g as unknown as {
    NEON_DRIVE_SCHOOL: Record<string, { gates: Array<[number, number, number]> }>;
    startDriveSchool(id: string): boolean;
    schoolGate(): { x: number; z: number; radius: number } | null;
    stepDriveSchool(): boolean;
    getDriveSchool(): { index: number; stage: string; note: string };
  };
  Object.assign(g.state, { phase: "running", onFoot: false, speed: 0, x: 0, z: 0 });
  assert.equal(s.startDriveSchool("unbekannt"), false);
  for (const [id, p] of Object.entries(s.NEON_DRIVE_SCHOOL)) {
    assert.ok(s.startDriveSchool(id));
    for (const [index, goal] of p.gates.entries()) {
      const gate = s.schoolGate()!;
      assert.deepEqual([gate.x, gate.z, gate.radius], Array.from(goal));
      Object.assign(g.state, { x: gate.x + gate.radius + 0.3, z: gate.z });
      assert.equal(s.stepDriveSchool(), false);
      const shouldStop = id === "brake" && index === p.gates.length - 1;
      Object.assign(g.state, { x: gate.x, z: gate.z, speed: shouldStop ? 7 : 13 });
      if (shouldStop) {
        assert.equal(s.stepDriveSchool(), false);
        assert.match(s.getDriveSchool().note, /anhalten/i);
        g.state.speed = 1.0;
      }
      assert.ok(s.stepDriveSchool());
    }
    assert.equal(s.getDriveSchool().stage, "done");
    assert.equal(s.schoolGate(), null);
  }
  assert.ok(s.startDriveSchool("narrow"));
  assert.equal(s.getDriveSchool().index, 0);
});

test("Neonhain: Drei Autocross-Runden sind fahrbar, Gegner sind vergleichbar und Abkürzungen zählen nicht", () => {
  const g = runGameSandbox();
  type Track = { path: Array<[number, number]>; name: string };
  const u = g as unknown as {
    NEON_AUTOCROSS: Record<string, Track>;
    startAutocross(id: string): boolean;
    autocrossGate(): { x: number; z: number } | null;
    autocrossOpponent(track: Track, t: number, i: number): { x: number; z: number; finish: number };
    stepAutocross(dt: number): boolean;
    getAutocross(): { stage: string; index: number; place: number };
  };
  Object.assign(g.state, { phase: "running", onFoot: false, speed: 5, x: 0, z: 0 });
  assert.equal(Object.keys(u.NEON_AUTOCROSS).length, 3);
  assert.equal(u.startAutocross("unbekannt"), false);
  for (const [id, t] of Object.entries(u.NEON_AUTOCROSS)) {
    assert.equal(u.autocrossOpponent(t, 0, 0).x, t.path[0][0]);
    assert.ok(u.autocrossOpponent(t, 3, 0).finish > u.autocrossOpponent(t, 3, 1).finish);
    for (let i = 1; i < t.path.length; i++) {
      const [x, z] = t.path[i - 1],
        [a, b] = t.path[i];
      for (let k = 0; k <= 20; k++) {
        const f = k / 20,
          cx = x + (a - x) * f,
          cz = z + (b - z) * f;
        const obstruction = g.colliders.find(
          (p) => cx + 1.15 > p.x0 && cx - 1.15 < p.x1 && cz + 1.15 > p.z0 && cz - 1.15 < p.z1,
        );
        assert.ok(!obstruction, `${id} fährt frei bei ${cx},${cz}`);
      }
    }
    assert.ok(u.startAutocross(id));
    const [x0, z0] = t.path[0];
    Object.assign(g.state, { x: x0, z: z0 });
    assert.ok(u.stepAutocross(0.05));
    const [x2, z2] = t.path[2];
    Object.assign(g.state, { x: x2, z: z2 });
    assert.equal(u.stepAutocross(0.15), false);
    assert.equal(u.getAutocross().index, 1, "Übersprungenes Tor zählt nicht");
    Object.assign(g.state, { x: x0 + 70, z: z0 + 66 });
    assert.equal(u.stepAutocross(2), false);
    assert.equal(u.getAutocross().stage, "void");
    assert.ok(u.startAutocross(id));
    for (const [x, z] of t.path) {
      Object.assign(g.state, { x, z });
      assert.ok(u.stepAutocross(3.2));
    }
    assert.equal(u.getAutocross().stage, "done");
    assert.ok(u.getAutocross().place >= 1 && u.getAutocross().place <= 3);
  }
});

test("Neonhain: Wochenendkalender folgt der Spieluhr und markiert reale Ziele ohne Internet", () => {
  const g = runGameSandbox();
  type Event = { id: string; day: number; opens: number; closes: number; destination: string };
  const w = g as unknown as {
    NEON_WEEKEND_EVENTS: Event[];
    weekendEventState(e: Event, day: number, t: number): string;
    markWeekendEvent(id: string): boolean;
    getNeonWeekday(): number;
    getWeekendDestination(): { id: string } | null;
  };
  assert.equal(w.getNeonWeekday(), 4);
  assert.equal(w.NEON_WEEKEND_EVENTS.length, 3);
  assert.ok(w.NEON_WEEKEND_EVENTS.every((x) => x.day === 5 || x.day === 6));
  const e = w.NEON_WEEKEND_EVENTS[0];
  assert.equal(w.weekendEventState(e, 4, 0), "Geplant");
  assert.equal(w.weekendEventState(e, 5, 7.99 / 24), "Heute später");
  assert.equal(w.weekendEventState(e, 5, 8 / 24), "Jetzt offen");
  assert.equal(w.weekendEventState(e, 5, 14 / 24), "Für heute vorbei");
  Object.assign(g.state, { phase: "paused", timeOfDay: 0.99 });
  const cycle = g.selectedDayCycle(g.dayCycleSelect.value);
  g.advanceWorldClock(cycle * 0.02);
  assert.equal(w.getNeonWeekday(), 4);
  g.state.phase = "running";
  g.advanceWorldClock(cycle * 0.02);
  assert.equal(w.getNeonWeekday(), 5);
  assert.ok(w.markWeekendEvent(e.id));
  assert.equal(w.getWeekendDestination()?.id, e.destination);
  assert.equal(w.markWeekendEvent("unbekannt"), false);
  g.advanceWorldClock(cycle * 1.1);
  assert.equal(w.getNeonWeekday(), 6);
});

test("Neonhain: Vier Bezirksrunden bleiben getrennt und abgeschlossene Bezirke zählen nicht doppelt", () => {
  const g = runGameSandbox();
  const t = g as unknown as {
    NEON_DISTRICT_TOURS: Record<string, { path: Array<[number, number]> }>;
    districtToursFinished: Set<string>;
    startDistrictTour(id: string): boolean;
    stepDistrictTour(): boolean;
    districtTourTarget(): { x: number; z: number } | null;
  };
  Object.assign(g.state, { phase: "running", onFoot: false, speed: 5, x: 0, z: 0 });
  assert.equal(t.startDistrictTour("unbekannt"), false);
  for (const [id, route] of Object.entries(t.NEON_DISTRICT_TOURS)) {
    assert.ok(t.startDistrictTour(id));
    const [xa, za] = route.path.at(-2)!;
    Object.assign(g.state, { x: xa, z: za });
    assert.equal(t.stepDistrictTour(), false, "Ein späterer Punkt ersetzt den Start nicht");
    for (const [x, z] of route.path) {
      const p = t.districtTourTarget()!;
      assert.deepEqual([p.x, p.z], [x, z]);
      assert.ok(g.walkCanStand(x, z), `Freier Straßenpunkt ${id}: ${x}/${z}`);
      Object.assign(g.state, { x, z });
      assert.ok(t.stepDistrictTour());
    }
    assert.equal(t.districtTourTarget(), null);
    assert.ok(t.districtToursFinished.has(id));
  }
  assert.equal(t.districtToursFinished.size, 4);
  assert.ok(t.startDistrictTour("funk"));
  for (const [x, z] of t.NEON_DISTRICT_TOURS.funk.path) {
    Object.assign(g.state, { x, z });
    assert.ok(t.stepDistrictTour());
  }
  assert.equal(t.districtToursFinished.size, 4);
});

test("Neonhain: Streckeneditor verwirft Wasser, nahe Duplikate und falsche Werte", () => {
  const g = runGameSandbox();
  const e = g as unknown as {
    routeEditorPoints: Array<{ x: number; z: number }>;
    appendCustomCheckpoint(x: number, z: number): boolean;
    removeCustomCheckpoint(): boolean;
    startCustomRoute(): boolean;
    stopCustomRoute(): boolean;
    stepCustomRoute(): boolean;
  };
  Object.assign(g.state, { phase: "running", onFoot: false, speed: 5, x: 0, z: 0 });
  g.trafficCars.length = g.parkedCars.length = g.eastTraffic.length = 0;
  assert.equal(e.startCustomRoute(), false);
  assert.equal(e.appendCustomCheckpoint(NaN, 0), false);
  assert.equal(e.appendCustomCheckpoint(0, 2000), false);
  assert.equal(e.appendCustomCheckpoint(345, 28), false);
  assert.ok(e.appendCustomCheckpoint(20, 0));
  assert.equal(e.appendCustomCheckpoint(22, 0), false);
  assert.ok(e.appendCustomCheckpoint(35, 0));
  assert.ok(e.appendCustomCheckpoint(50, 0));
  assert.ok(e.removeCustomCheckpoint());
  assert.equal(e.routeEditorPoints.length, 2);
  assert.ok(e.startCustomRoute());
  assert.equal(e.removeCustomCheckpoint(), false);
  Object.assign(g.state, { x: 35, z: 0 });
  assert.equal(e.stepCustomRoute(), false);
  Object.assign(g.state, { x: 20, z: 0 });
  assert.ok(e.stepCustomRoute());
  Object.assign(g.state, { x: 35, z: 0 });
  assert.ok(e.stepCustomRoute());
  assert.equal(e.stopCustomRoute(), false);
  assert.equal(e.routeEditorPoints.length, 2);
});

test("Neonhain: Designpakete erlauben ausschließlich geprüfte kosmetische Optionen", () => {
  const g = runGameSandbox();
  const c = g as unknown as {
    parseCosmeticPackage(raw: unknown): { name: string; style: Record<string, string> } | null;
  };
  const good = {
    version: 1,
    name: "Ufer-Design",
    paint: "petrol",
    rim: "bronze",
    seat: "sand",
    body: "tour",
  };
  assert.equal(c.parseCosmeticPackage(good), null);
  assert.equal(c.parseCosmeticPackage(JSON.stringify({ ...good, model: "transit" })), null);
  assert.equal(c.parseCosmeticPackage(JSON.stringify({ ...good, version: 2 })), null);
  assert.equal(c.parseCosmeticPackage(JSON.stringify({ ...good, paint: "#123456" })), null);
  assert.equal(c.parseCosmeticPackage(JSON.stringify({ ...good, name: "<b>Bucht</b>" })), null);
  assert.equal(c.parseCosmeticPackage(" ".repeat(462)), null);
  const pkg = c.parseCosmeticPackage(JSON.stringify(good))!;
  assert.equal(pkg.name, good.name);
  assert.equal(pkg.style.paint, "petrol");
  const original = g.state.vehicleVisual;
  assert.equal(c.parseCosmeticPackage(JSON.stringify(good))?.style.rim, "bronze");
  assert.equal(
    g.state.vehicleVisual,
    original,
    "Prüfen und Vorschau ändern den aktuellen Spielstand nicht",
  );
  g.state.phase = "paused";
  assert.ok(g.commitWorkshop(pkg.style));
  assert.equal(g.state.vehicleVisual.paint, "petrol");
});

test("Neonhain: Fünf kurze Einführungen sind freiwillig, separat und haben nur passende Übungsorte", () => {
  const g = runGameSandbox();
  const t = g as unknown as {
    NEON_BEGINNER_GUIDES: Record<string, { steps: string[]; destination?: string }>;
    chooseBeginnerGuide(id: string): boolean;
    shiftBeginnerGuide(n: number): boolean;
    markGuideDestination(): boolean;
    getGuideIndex(): number;
    getWeekendDestination(): { id: string } | null;
  };
  assert.equal(t.getWeekendDestination(), null);
  assert.deepEqual(Object.keys(t.NEON_BEGINNER_GUIDES), ["drive", "walk", "map", "fly", "save"]);
  assert.equal(t.chooseBeginnerGuide("nicht vorhanden"), false);
  for (const [key, guide] of Object.entries(t.NEON_BEGINNER_GUIDES)) {
    assert.equal(guide.steps.length, 3);
    assert.ok(t.chooseBeginnerGuide(key));
    assert.equal(t.getGuideIndex(), 0);
    assert.equal(t.shiftBeginnerGuide(-1), false);
    assert.ok(t.shiftBeginnerGuide(1));
    assert.ok(t.shiftBeginnerGuide(1));
    assert.equal(t.shiftBeginnerGuide(1), false);
    assert.equal(t.markGuideDestination(), !!guide.destination);
    if (guide.destination) assert.equal(t.getWeekendDestination()?.id, guide.destination);
  }
});

test("Neonhain: Stadtblock-Puffer zählen exakt und alte Grafikgenerationen bleiben nicht resident", () => {
  const g = runGameSandbox();
  const t = g as unknown as {
    districtStreamReport(
      blocks: Array<{ vertices?: Float32Array; mesh?: { generation: number } | null }>,
    ): { total: number; resident: number; count: number };
    districtShouldEvict(last: number, frame: number): boolean;
  };
  const n = t.districtStreamReport([
    { vertices: new Float32Array(10), mesh: { generation: 0 } },
    { vertices: new Float32Array(20), mesh: null },
    { vertices: new Float32Array(30), mesh: { generation: -1 } },
    { mesh: { generation: 0 } },
  ]);
  assert.equal(n.total, 240);
  assert.equal(n.resident, 40);
  assert.equal(n.count, 1);
  assert.equal(t.districtShouldEvict(-1, 500), false);
  assert.equal(t.districtShouldEvict(0, 36), false);
  assert.equal(t.districtShouldEvict(0, 37), true);
});

test("Neonhain: Fotoalbum begrenzt Bildgröße und behandelt Löschen sowie volle Alben ohne Datenverlust", () => {
  const g = runGameSandbox();
  const a = g as unknown as {
    albumPhotoDimensions(w: number, h: number): [number, number] | null;
    requestAlbumPhoto(): boolean;
    removeAlbumPhoto(id: number): boolean;
    neonPhotoAlbum: Array<{
      id: number;
      shot: { style: Record<string, string>; setAttribute: () => void };
    }>;
  };
  assert.deepEqual(Array.from(a.albumPhotoDimensions(840, 420)!), [420, 210]);
  assert.deepEqual(Array.from(a.albumPhotoDimensions(180, 720)!), [105, 420]);
  assert.equal(a.albumPhotoDimensions(0, 720), null);
  for (let id = 1; id <= 12; id++)
    a.neonPhotoAlbum.push({ id, shot: { style: {}, setAttribute: () => {} } });
  assert.equal(a.requestAlbumPhoto(), false);
  assert.equal(a.neonPhotoAlbum.length, 12);
  assert.equal(a.removeAlbumPhoto(99), false);
  assert.ok(a.removeAlbumPhoto(2));
  assert.equal(a.neonPhotoAlbum.length, 11);
  assert.ok(a.requestAlbumPhoto());
});

test("Neonhain: Kollisionsprüfung meldet echte Sperren und verwechselt Fußwege nicht mit Autos", () => {
  const g = runGameSandbox();
  type Lane = { id: string; from: { x: number; z: number }; to: { x: number; z: number } };
  type Box = { x0: number; x1: number; z0: number; z1: number; vehicleOnly?: boolean };
  const u = g as unknown as {
    NEON_COLLISION_LANES: Lane[];
    runCollisionCorridor(
      p: Lane,
      c?: Box[],
    ): { ok: boolean; blocked: null | { x: number; z: number }; samples: number };
  };
  const [bridge, ramp] = u.NEON_COLLISION_LANES;
  assert.ok(u.runCollisionCorridor(bridge).ok);
  assert.ok(u.runCollisionCorridor(ramp).ok);
  const roadBlock = { x0: 310, x1: 311, z0: 52.5, z1: 54 };
  const result = u.runCollisionCorridor(bridge, [roadBlock]);
  assert.equal(result.ok, false);
  assert.ok(result.blocked && Math.abs(result.blocked.x - 310) < 3.0);
  assert.equal(
    u.runCollisionCorridor(ramp, [
      { x0: 757.4, x1: 758.6, z0: -101.3, z1: -100.9, vehicleOnly: true },
    ]).ok,
    true,
  );
  assert.equal(
    u.runCollisionCorridor(ramp, [{ x0: 757.4, x1: 758.6, z0: -101.3, z1: -100.9 }]).ok,
    false,
  );
});

test("Neonhain: Testgarage probiert Fahrzeuge und Räume ohne Änderungen am normalen Spielstand", () => {
  const g = runGameSandbox();
  type Probe = {
    x: number;
    z: number;
    travel: number;
    mode: string;
    heading: number;
    bumps: number;
  };
  const t = g as unknown as {
    freshSafeGarage(id: string, mode: string): Probe | null;
    stepSafeGarage(p: Probe, key: string): boolean;
    safeGarageShape(p: Probe): { hw: number; hl: number };
  };
  const original = [g.state.carId, g.state.x, g.state.z, g.state.score, g.state.fuel];
  assert.equal(t.freshSafeGarage("lindenBus", "unbekannt"), null);
  const bus = t.freshSafeGarage("lindenBus", "track")!,
    bike = t.freshSafeGarage("cityBike", "track")!;
  assert.ok(t.safeGarageShape(bus).hl > t.safeGarageShape(bike).hl);
  assert.equal(t.stepSafeGarage(bus, "unbekannt"), false);
  assert.ok(t.stepSafeGarage(bus, "forward"));
  assert.ok(bus.travel > 0);
  const room = t.freshSafeGarage("kaito", "loft")!;
  assert.ok(t.stepSafeGarage(room, "left"));
  assert.ok(t.stepSafeGarage(room, "forward"));
  for (let i = 0; i < 100; i++) t.stepSafeGarage(room, "forward");
  assert.ok(room.bumps > 0 && room.z > 0);
  assert.deepEqual([g.state.carId, g.state.x, g.state.z, g.state.score, g.state.fuel], original);
});

test("Neonhain: Silberwieks Fischstand und Fischersteg laden zum Gespräch ein, ohne den Weg zu sperren", () => {
  const g = runGameSandbox();
  const state = g.state;
  const people = g as unknown as {
    oldTownNeighborNear(x: number, z: number): { id: string } | null;
    speakOldTownNeighbor(): boolean;
  };
  const stand = people.oldTownNeighborNear(1116.1, -147.15);
  const pier = people.oldTownNeighborNear(1108, -181.25);
  assert.equal(stand?.id, "silver-fish-stand");
  assert.equal(pier?.id, "silver-pier");
  assert.equal(people.oldTownNeighborNear(1096.18, -160.3)?.id, "silver-cafe");
  assert.equal(people.oldTownNeighborNear(1108, -191.0), null);
  assert.equal(people.oldTownNeighborNear(1108, -194.5), null);
  for (const z of [-167.5, -174, -178, -182, -187, -191, -194.5]) {
    assert.equal(g.walkCanStand(1108, z), true, `clear pier centre at ${z}`);
  }
  assert.equal(g.walkCanStand(1099.28, -155.17), true, "kitchen pickup remains reachable");
  Object.assign(state, { phase: "running", onFoot: true, x: 1108, z: -181.25 });
  assert.equal(people.speakOldTownNeighbor(), true);
  assert.equal(people.speakOldTownNeighbor(), true);
  state.onFoot = false;
  assert.equal(people.speakOldTownNeighbor(), false);
});

test("Neonhain: natural beaches connect visible walkable coast, mountains and water without a tall wall", () => {
  const g = runGameSandbox();
  const west = g.NATURAL_COAST.find((s) => s.id === "west")!;
  const sun = g.NATURAL_COAST.find((s) => s.id === "sun-coast")!;
  assert.ok(west && sun);
  assert.ok(g.coastWidth(west, west.ridge) > 60);
  assert.ok(g.coastHeight(west, west.ridge, g.coastWidth(west, west.ridge) * 0.41) > 15);
  for (const shore of [west, sun]) {
    const entry = g
      .coastRailEntries(shore)
      .find((t) => Math.abs(t - (shore.id === "west" ? -82 : 748)) < 25)!;
    assert.ok(Number.isFinite(entry));
    const onShore = g.coastPoint(shore, entry, 0.34);
    const atEntry = g.coastPoint(shore, entry, 0.003);
    assert.ok(g.walkCanStand(atEntry[0], atEntry[2]), shore.id + " marked entry");
    assert.ok(g.walkCanStand(onShore[0], onShore[2]), shore.id + " walkable terrain");
    assert.ok(Math.abs(g.groundHeight(onShore[0], onShore[2]) - onShore[1]) < 0.001);
    const off = g.coastPoint(shore, entry, 1);
    assert.equal(g.naturalCoastAt(off[0], off[2]), null);
    assert.equal(
      g.walkCanStand(
        off[0] + (shore.axis === "x" ? shore.sign * 2 : 0),
        off[2] + (shore.axis === "z" ? shore.sign * 2 : 0),
      ),
      false,
    );
  }
  assert.ok(g.NATURAL_COAST.some((s) => s.id === "north-west"));
});

test("Neonhain: four new premium vehicle types retain distinctive geometry, physics and parked discovery", () => {
  const g = runGameSandbox();
  const ids = ["porscheTaycan", "porscheCayenne", "mercedesC", "mercedesG"] as const;
  const { buildCar, CARS, VERTEX_FLOATS } = g;
  const roof = (mesh: number[]) =>
    mesh.reduce((top, y, i) => (i % VERTEX_FLOATS === 1 ? Math.max(top, y) : top), 0);
  const meshes = ids.map((id) => buildCar(CARS[id].color, id, false));
  for (const [i, id] of ids.entries()) {
    assert.match(html, new RegExp(`<option value="${id}">`));
    assert.ok(meshes[i].length > 2000 && meshes[i].every(Number.isFinite));
    const withWheels = buildCar(CARS[id].color, id, true);
    assert.ok(withWheels.length > meshes[i].length && withWheels.every(Number.isFinite));
    assert.ok(Number.isFinite(CARS[id].accel) && Number.isFinite(CARS[id].grip));
    assert.ok(g.parkedCars.some((car) => car.model === id));
  }
  assert.ok(roof(meshes[0]) < roof(meshes[2]));
  assert.ok(roof(meshes[2]) < roof(meshes[1]));
  assert.ok(roof(meshes[1]) < roof(meshes[3]));
  const helpers = g as unknown as {
    drivetrainClass(id: string): string;
    cockpitProfile(id: string): string;
    cockpitInteriorArrays(kind: string): number[];
  };
  assert.deepEqual(ids.map(helpers.drivetrainClass), ["all", "all", "rear", "all"]);
  assert.deepEqual(ids.map(helpers.cockpitProfile), ["sport", "premiumSUV", "sport", "offroad"]);
  for (const kind of ["premiumSUV", "offroad"])
    assert.ok(helpers.cockpitInteriorArrays(kind).every(Number.isFinite));
  const save = readFileSync("src/lib/neonhain-local-saves.ts", "utf8");
  for (const id of ids) assert.match(save, new RegExp(`"${id}"`));
});

const SCULPTED_CARS = [
  "kaito",
  "comet",
  "transit",
  "chiron",
  "porsche911",
  "marinaSpyder",
  "kammSUV",
  "vortexEV",
  "porscheTaycan",
  "porscheCayenne",
  "mercedesC",
  "mercedesG",
];

test("Neonhain: geformte Karosserien bleiben im Kollisionsmaß, sind rund schattiert und symmetrisch", () => {
  const { buildCar, VERTEX_FLOATS: stride } = runGameSandbox();
  const shapes = new Set<string>();
  for (const id of SCULPTED_CARS) {
    const body = buildCar("#58d8cb", id, false);
    let left = 0;
    let right = 0;
    let top = 0;
    let smooth = 0;
    for (let i = 0; i < body.length; i += stride) {
      const [x, y, z, nx, ny, nz] = body.slice(i, i + 6);
      assert.ok(Math.abs(x) <= 1.08 && Math.abs(z) <= 2.18 && y > 0.1, id + " Außenmaß");
      assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 0.01, id + " Normale");
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.max(top, y);
      // Shared normals make neighbouring faces read as one curved panel.
      if (i % (3 * stride) === 0 && body[i + 9] === 3 && body[i + stride + 3] !== nx) smooth++;
    }
    assert.ok(Math.abs(left + right) < 0.02, id + " ist links und rechts gleich breit");
    assert.ok(smooth > 3000, id + " hat runde Flächen");
    shapes.add([top.toFixed(2), body.length].join());
  }
  assert.equal(shapes.size, SCULPTED_CARS.length, "jedes Modell hat eine eigene Form");
});

test("Neonhain: ferne geparkte Autos sind leicht, Räder sitzen bündig in der Karosserie", () => {
  const { buildCar, VERTEX_FLOATS: stride } = runGameSandbox();
  const light = buildCar as unknown as (
    color: string,
    id: string,
    wheels: boolean,
    visual: null,
    light: boolean,
  ) => number[];
  for (const id of ["comet", "marinaSpyder", "mercedesG"]) {
    const near = light("#58d8cb", id, true, null, false);
    const far = light("#58d8cb", id, true, null, true);
    assert.ok(far.length < near.length * 0.45, id);
    assert.ok(far.every(Number.isFinite));
    const wheels = near.slice(light("#58d8cb", id, false, null, false).length);
    for (let i = 0; i < wheels.length; i += stride)
      assert.ok(Math.abs(wheels[i]) < 0.97 && wheels[i + 1] > 0, id + " Rad");
  }
  assert.match(html, /carBuilds = 2;/);
  assert.match(html, /closeCars\.size >= 6/);
});

test("Neonhain: Gras, Laub und Fensterdetails sind an die Qualität gebunden und haben einen Rückweg", () => {
  assert.match(html, /function greenRange\(scale\) \{\s*if \(scale <= 0\.6\) return null;/);
  assert.match(html, /if \(!ext \|\| attribs\.aPatch < 0 \|\| attribs\.aGround < 0\) return null;/);
  assert.match(html, /nightGlow = greenery = undefined;/);
});

test("Neonhain VECTOR: launch, pause, aerial combat, landing and re-entry use one world", () => {
  const g = runGameSandbox();
  const { state: s } = g;
  const tick = (n: number) => {
    for (let i = 0; i < n; i++) g.stepVector(0.05);
  };
  s.speed = 14;
  g.launchVector(true);
  assert.equal(g.flight(), null);
  s.speed = 0;
  g.launchVector(true);
  assert.equal(g.flight()?.stage, "rise");
  const parked = s.lastVehicle;
  assert.ok(parked && s.onFoot);
  tick(34);
  assert.equal(g.flight()?.stage, "flight");
  g.togglePause();
  const before = g.flight()?.time;
  tick(20);
  assert.equal(g.flight()?.time, before);
  g.togglePause();
  g.vectorLanding();
  assert.equal(g.flight()?.stage, "flight");
  const phases = new Set<string>();
  for (let i = 0; i < 6000; i++) {
    const v = g.flight();
    if (!v) break;
    phases.add(v.mission);
    const target = g.vectorTarget();
    const turn = g.vectorBearing(target);
    const distance = g.vectorDistance(target);
    // Height is a separate control; the test pilot simply follows the ring.
    if (["signal", "skyline"].includes(v.mission)) v.altitude = target.y;
    const enemy = ["drones", "wave", "boss"].includes(v.mission);
    s.input.left = turn > 0.05;
    s.input.right = turn < -0.05;
    s.input.gas = Math.abs(turn) < 0.22 && distance > (enemy ? 45 : 12);
    s.input.handbrake = enemy;
    if (v.mission === "boss" && distance < 75 && Math.abs(turn) < 0.3) g.vectorPower();
    if (v.mission === "return" && Math.hypot(target.x - s.x, target.z - s.z) <= 13)
      g.vectorLanding();
    tick(1);
  }
  assert.deepEqual([...phases], ["signal", "drones", "skyline", "wave", "boss", "return"]);
  assert.equal(g.flight(), null);
  assert.equal(s.score, 1200);
  assert.equal(s.checkpoints, 1);
  assert.ok(s.onFoot && s.lastVehicle === parked);
  g.toggleVehicle();
  assert.equal(s.onFoot, false);
  assert.equal(s.lastVehicle, null);
  g.launchVector(false);
  tick(40);
  assert.equal(g.flight()?.mission, "free");
  g.recoverPlayer();
  assert.equal(g.flight(), null);
  assert.equal(s.onFoot, false);
  assert.equal(s.score, 1200);
});

test("Neonhain Vector: die Skyline verbindet beide Städte ohne Lücke für Rad und Fuß", () => {
  const g = runGameSandbox();
  g.eastTraffic.length = 0;
  // West city, A1, island and east coast form one drivable line; the ferry canal stays water.
  for (let x = 195; x <= 520; x += 1) assert.ok(g.walkCanStand(x, -5.5), `A1 bei ${x}`);
  for (let z = -4; z >= -150; z -= 1) assert.ok(g.walkCanStand(300, z), `Avenue bei ${z}`);
  for (let z = 52; z <= 150; z += 1) assert.ok(g.walkCanStand(350, z), `Südavenue bei ${z}`);
  for (const x of [260, 300, 350, 440]) assert.equal(g.walkCanStand(x, 30), false, "Fährkanal");
  const towers = g.roofBoxes.filter((b) => b.x0 > 243 && b.x1 < 457);
  assert.ok(towers.length >= 40);
  assert.ok(Math.max(...towers.map((b) => b.top)) > 150);
  for (const b of g.roofBoxes) assert.ok(b.top > 0 && b.top < 200 && b.x1 > b.x0 && b.z1 > b.z0);
});

test("Neonhain Vector: Häuser sind fest, Dächer begehbar und das Seil schwingt weiter", () => {
  const g = runGameSandbox();
  const { state: s } = g;
  g.launchVector(false);
  for (let i = 0; i < 40; i++) g.stepVector(0.05);
  const v = g.flight()!;
  v.nextEvent = 1e9;
  const tower = g.roofBoxes.reduce((a, b) => (b.top > a.top ? b : a));
  const cx = (tower.x0 + tower.x1) / 2;
  const place = (x: number, z: number, y: number, heading: number) => {
    Object.assign(s, { x, z, heading });
    Object.assign(v, { y, altitude: y, speed: 0, mode: "fly" });
  };
  // Full speed against the facade never ends inside the house; pushing on climbs over the top.
  place(cx, tower.z0 - 30, 45, 0);
  s.input.gas = true;
  let top = 0;
  for (let i = 0; i < 400; i++) {
    g.stepVector(0.05);
    assert.ok(!g.vectorInside(s.x, v.y, s.z), `im Haus bei Schritt ${i}`);
    top = Math.max(top, v.y);
  }
  assert.ok(top > tower.top);
  // Descending on the roof turns flight into a run, and running off the edge into a fall.
  s.input.gas = false;
  place(cx, (tower.z0 + tower.z1) / 2, tower.top + 20, 0);
  g.heldKeys.add("KeyJ");
  for (let i = 0; i < 80 && v.mode !== "run"; i++) g.stepVector(0.05);
  g.heldKeys.clear();
  assert.equal(v.mode, "run");
  assert.ok(Math.abs(v.y - 1 - tower.top) < 0.3);
  s.input.gas = true;
  for (let i = 0; i < 80 && v.mode === "run"; i++) g.stepVector(0.05);
  assert.equal(v.mode, "fall");
  // Holding the rope chains swings between the towers and stays outside every wall.
  s.input.gas = false;
  place(300, -20, 45, Math.PI);
  const before = v.swings;
  g.heldKeys.add("KeyE");
  let fastest = 0;
  for (let i = 0; i < 130; i++) {
    g.stepVector(0.03);
    fastest = Math.max(fastest, v.speed);
    assert.ok(!g.vectorInside(s.x, v.y, s.z));
    assert.ok(v.y >= g.vectorSurface(s.x, s.z, v.y - 1) + 0.9);
  }
  assert.ok(v.swings - before >= 2, "mindestens zwei Schwünge");
  assert.ok(fastest > 30);
  g.heldKeys.clear();
  for (let i = 0; i < 120; i++) g.stepVector(0.05);
  assert.ok(["fly", "run"].includes(v.mode), "nach dem Loslassen fängt sich der Anzug");
});

test("Neonhain Vector: freie Stadt meldet Alarm und Rettung mit ehrlichen Punkten", () => {
  const g = runGameSandbox();
  const { state: s } = g;
  g.launchVector(false);
  for (let i = 0; i < 40; i++) g.stepVector(0.05);
  const v = g.flight()!;
  Object.assign(s, { x: 300, z: -60 });
  v.nextEvent = 0;
  g.stepVector(0.05);
  assert.equal(v.event?.kind, "alarm");
  assert.ok(v.targets.length >= 2);
  g.vectorLanding();
  assert.equal(v.stage, "flight", "Landen erst nach dem Alarm");
  v.targets.length = 0;
  v.event = null;
  v.nextEvent = 0;
  g.stepVector(0.05);
  assert.equal(v.event?.kind, "rescue");
  for (const step of [0, 1]) {
    const p = v.event!.points[step];
    Object.assign(s, { x: p.x, z: p.z });
    v.y = v.altitude = p.y;
    g.stepVector(0.05);
  }
  assert.equal(v.event, null);
  assert.equal(s.score, 250);
});

test("Neonhain Vector: Navigation führt über die richtige Brücke in beide Inselhälften", () => {
  const g = runGameSandbox();
  g.trafficCars.length = g.parkedCars.length = g.eastTraffic.length = 0;
  const west = { x: 100, z: -100 };
  const east = { x: 627, z: 111 };
  const north = { x: 372, z: -100 };
  const south = { x: 325, z: 100 };
  const between = (a: { x: number; z: number }, b: { x: number; z: number }) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z));
    return Array.from({ length: n + 1 }, (_, i) => ({
      x: a.x + ((b.x - a.x) * i) / Math.max(1, n),
      z: a.z + ((b.z - a.z) * i) / Math.max(1, n),
    }));
  };
  for (const [from, to] of [
    [west, north],
    [north, west],
    [east, north],
    [west, south],
    [south, west],
    [east, south],
    [south, east],
    [north, south],
  ]) {
    const way = g.routeToPersonalDestination(from, to, "short");
    const label = JSON.stringify([from, to]);
    assert.ok(Math.hypot(way[0].x - from.x, way[0].z - from.z) < 8, label);
    assert.ok(Math.hypot(way.at(-1)!.x - to.x, way.at(-1)!.z - to.z) < 8, label);
    for (let i = 1; i < way.length; i++)
      for (const p of between(way[i - 1], way[i]))
        if (p.x > 212 && p.x < 505) {
          const land = g.onSkyline(p.x, p.z) || Math.abs(p.z) < 13 || Math.abs(p.z - 50) < 7;
          assert.ok(land, `${label} im Wasser bei ${p.x.toFixed()}, ${p.z.toFixed()}`);
          assert.ok(!g.vectorInside(p.x, 2, p.z), `${label} im Haus`);
        }
  }
});

test("Neonhain: Kleidung, Waffen und Hunde im Spiel passen zu den geprüften Spielständen", () => {
  const cast = JSON.parse(
    readFileSync(resolve(process.cwd(), "scripts/neonhain-people.json"), "utf8"),
  ) as { people: Record<string, unknown>; dogs: Record<string, unknown> };
  const from = inlineJs.indexOf("      const WEAPONS = {");
  const { WEAPONS, OUTFITS, DOGS } = vm.runInNewContext(
    inlineJs.slice(from, inlineJs.indexOf("      const HEROES = {", from)) +
      /const DOGS = \{.*\};/.exec(inlineJs)?.[0] +
      "\n;({ WEAPONS, OUTFITS, DOGS })",
  ) as {
    WEAPONS: Record<string, { mag?: number; damage: number; price?: number }>;
    OUTFITS: Record<string, [string, string, number][]>;
    DOGS: Record<string, unknown>;
  };
  const saves = readFileSync(resolve(process.cwd(), "src/lib/neonhain-local-saves.ts"), "utf8");
  for (const [look, list] of Object.entries(OUTFITS)) {
    const ids = list.map(([id]) => id);
    assert.ok(saves.includes(`${look}: ${JSON.stringify(ids).replaceAll(",", ", ")}`), look);
    for (const id of ids) assert.ok(cast.people[id], id + " fehlt im Bildpaket");
    assert.equal(list[0][2], 0, "die erste Kleidung ist frei");
  }
  for (const [id, weapon] of Object.entries(WEAPONS)) {
    if (id === "fist") continue;
    assert.ok(new RegExp(`  ${id}: ${weapon.mag ?? 0},`).test(saves), id);
    assert.ok(weapon.damage > 0 && (weapon.price ?? 0) > 0);
  }
  assert.deepEqual(Object.keys(DOGS), Object.keys(cast.dogs));
});

test("Neonhain: Vollbildkarte und Zielsuche kennen Waffenhändler, Kleidung, Tiere und Ware", () => {
  const g = runGameSandbox();
  const catalog = g.destinationCatalog() as unknown as Array<{
    id: string;
    name: string;
    kind?: string;
    tags: string;
    x: number;
    z: number;
  }>;
  assert.equal(new Set(catalog.map((place) => place.id)).size, catalog.length, "Eindeutige Orte");
  for (const kind of ["guns", "clothes", "pets", "stash"]) {
    const places = catalog.filter((place) => place.kind === kind);
    assert.ok(places.length >= 2, kind + " ist auf der Karte");
    for (const place of places) assert.ok(g.walkCanStand(place.x, place.z), place.name);
  }
  assert.ok(g.findDestinations("Waffen").some((place) => /Viktor/.test(place.name)));
  // The map is a real modal dialog: it stops the game loop and closes with pause or lost graphics.
  assert.match(html, /<dialog id="city-map" aria-labelledby="city-map-title">/);
  assert.match(html, /const mapModalOpen = [^;]*cityMap\.open === true;/);
  assert.equal(html.split("if (cityMap.open) cityMap.close();").length - 1, 2);
});

test("Neonhain Vector: der Anzug fliegt durch kein Haus, auch nicht durch Türme, Läden und Hallen", () => {
  const g = runGameSandbox();
  const { state: s } = g;
  g.launchVector(false);
  for (let i = 0; i < 40; i++) g.stepVector(0.05);
  const v = g.flight()!;
  v.nextEvent = 1e9;
  s.input.gas = true;
  // Every building people can walk into is a body for the suit as well.
  for (const room of g.ENTERED)
    assert.ok(g.vectorInside(room.x, 2, room.z), `Haus ohne Körper bei ${room.x}/${room.z}`);
  const round = g.roofBoxes.filter((b) => b.round);
  assert.ok(round.length >= 6, "runde Türme");
  const goals = [
    ...g.ENTERED.map((room) => ({ x: room.x, z: room.z, y: 2.2 })),
    ...round.slice(0, 8).map((b) => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, y: 9 })),
    ...g.roofBoxes
      .filter((b, i) => !b.round && b.top > 14 && i % 31 === 0)
      .map((b) => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, y: 8 })),
  ];
  for (const goal of goals)
    for (const heading of [0, 1.1, 2.4, 3.9, 5.2]) {
      const x = goal.x - Math.sin(heading) * 34;
      const z = goal.z - Math.cos(heading) * 34;
      if (g.vectorInside(x, goal.y - 0.4, z, 0.9)) continue;
      Object.assign(s, { x, z, heading });
      Object.assign(v, { y: goal.y, altitude: goal.y, speed: 90, mode: "fly" });
      // Long steps, as on a slow phone.
      for (let i = 0; i < 14; i++) {
        g.stepVector(0.05);
        assert.ok(
          !g.vectorInside(s.x, v.y - 0.4, s.z),
          `im Haus ${goal.x}/${goal.z} bei ${s.x}/${v.y}/${s.z}`,
        );
      }
    }
});

test("Neonhain Vector: Sinken führt überall bis auf den Boden", () => {
  const g = runGameSandbox();
  const { state: s } = g;
  g.launchVector(false);
  for (let i = 0; i < 40; i++) g.stepVector(0.05);
  const v = g.flight()!;
  v.nextEvent = 1e9;
  for (const [x, z] of [
    [-49, 8],
    [0, -48],
    [300, -30],
    [660, -110],
    [690, -80],
    [760, -70],
  ]) {
    Object.assign(s, { x, z, heading: 0 });
    Object.assign(v, { y: 60, altitude: 60, speed: 0, mode: "fly" });
    g.heldKeys.add("KeyJ");
    for (let i = 0; i < 200 && v.mode !== "run"; i++) g.stepVector(0.05);
    g.heldKeys.clear();
    const floor = g.vectorSurface(s.x, s.z, v.y);
    assert.equal(v.mode, "run", `kein Boden bei ${x}/${z}`);
    assert.ok(Math.abs(v.y - 1 - floor) < 0.3, `schwebt bei ${x}/${z}: ${v.y} über ${floor}`);
  }
});

test("Neonhain Vector: zu Fuß gibt es eine eigene Kamera und Laufen in jede Richtung", () => {
  const g = runGameSandbox();
  const { state: s } = g;
  Object.assign(s, { onFoot: true, x: -49, z: 8, heading: 0, phase: "running" });
  const walk = (keys: string[], seconds: number) => {
    const from = { x: s.x, z: s.z };
    keys.forEach((key) => g.heldKeys.add(key));
    g.syncInput();
    for (let i = 0; i < seconds * 30; i++) g.updateWalking(1 / 30);
    g.heldKeys.clear();
    g.syncInput();
    return { x: s.x - from.x, z: s.z - from.z };
  };
  // D walks sideways at once instead of steering like a car, and the figure turns into its way.
  const right = walk(["KeyD"], 0.8);
  assert.ok(Math.abs(right.x) > 1.5 && Math.abs(right.z) < Math.abs(right.x) * 0.3);
  assert.ok(Math.abs(g.footView.yaw) < 0.05, "Kamera bleibt stehen");
  assert.ok(Math.abs(Math.sin(s.heading)) > 0.9, "Figur dreht sich");
  const left = walk(["KeyA"], 0.8);
  assert.ok(Math.sign(left.x) === -Math.sign(right.x));
  const back = walk(["KeyS"], 0.6);
  assert.ok(back.z < -0.8);
  // The view turns without moving the figure, looks up and down, and stays within its limits.
  const spot = { x: s.x, z: s.z, heading: s.heading };
  const lens = g.footCamera().position;
  g.turnFoot(1.2, 0.3);
  const turned = g.footCamera().position;
  assert.deepEqual({ x: s.x, z: s.z, heading: s.heading }, spot);
  assert.ok(Math.hypot(turned[0] - lens[0], turned[2] - lens[2]) > 2);
  assert.ok(turned[1] > lens[1]);
  g.turnFoot(0, 9);
  assert.ok(g.footView.pitch <= 0.85);
  g.turnFoot(0, -9);
  assert.ok(g.footView.pitch >= -0.5);
  // Forward follows the view; Shift runs faster.
  g.turnFoot(Math.PI / 2 - g.footYaw(), 0.4);
  const ahead = walk(["KeyW"], 0.5);
  assert.ok(ahead.x > Math.abs(ahead.z) * 3);
  const calm = g.footView.speed;
  walk(["KeyW", "ShiftLeft"], 0.2);
  assert.ok(g.footView.speed > calm * 1.3);
  // Whoever is placed somewhere new looks in that direction.
  s.heading = 2.5;
  assert.equal(g.footYaw(), 2.5);
  assert.match(
    html,
    /body\.touch \.hud\[data-on-foot="true"\] :is\(#steer-pad, #drive-pad\) \{\s*display: none;/,
  );
});

test("Neonhain: Paketdienst verlangt einen Halt, Präzision die Zielmitte", () => {
  const g = runGameSandbox();
  const t = g as unknown as {
    startDistrictTour(id: string, rule: string): boolean;
    stepDistrictTour(): boolean;
    districtTourTarget(): { x: number; z: number };
  };
  Object.assign(g.state, { phase: "running", onFoot: false, speed: 5 });
  assert.equal(t.startDistrictTour("funk", "bogus"), false);
  assert.ok(t.startDistrictTour("funk", "courier"));
  const start = t.districtTourTarget();
  Object.assign(g.state, { x: start.x, z: start.z });
  assert.equal(t.stepDistrictTour(), false);
  Object.assign(g.state, { speed: 0 });
  assert.ok(t.stepDistrictTour());
  assert.ok(t.startDistrictTour("funk", "precision"));
  Object.assign(g.state, { x: start.x + 4 });
  assert.equal(t.stepDistrictTour(), false);
  Object.assign(g.state, { x: start.x + 1 });
  assert.ok(t.stepDistrictTour());
});
