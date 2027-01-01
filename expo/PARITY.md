# Alo · Android-Abnahme vor Implementierung

66ccb129d191a6fcd75fcac20d3f51a1ca702c94

Alle Punkte offen. Je Eintrag mit denselben Testkonten auf Web und Android prüfen. Für dynamische Inhalte alle installierten Varianten und Berechtigungen abgleichen.

## Abnahmekriterien für jede Ansicht

- [ ] Screenshot bei gleicher Größe, Schrift, Dichte und Insets vergleichen, einschließlich Mira-Mond, Roboter, Begrüßung, Dock und Eingabeleiste

- [ ] Originalgrafiken, Schriftgrade, Farben, Abstände, Animationen, Timing und reduzierte Bewegung

- [ ] Tastatur, Gesten, Zurück, Deep Links, Drehung, Fokus und TalkBack

- [ ] Laden, leer, Fehler, offline, erneuter Versuch, fehlende Berechtigung und Wiederaufnahme

- [ ] Google PKCE, E-Mail, Registrierung, Tokenwechsel, Abmeldung und Kontowechsel ohne Datenübernahme

- [ ] Gleiche Supabase-IDs, Rollen, RLS, Echtzeit und Änderungen in beiden Richtungen

- [ ] Mira · Verlauf, Modelle, Gedächtnis, Anhänge, Diktat, Sprache, Werkzeuge, Agent und Geräte

- [ ] Nexus · Kontakte, Direktchats, Gruppen, Medien, Anrufe und Benachrichtigungen

- [ ] Health und Training · Quellen, Health Connect, Ernährung, Sensoren, Timer, Übungen, Ziele, XP und Verlauf

- [ ] Marketplace · Suche, Installation, Rechte, Erweiterungen, Veröffentlichung und Deinstallation

- [ ] Spiele · Eingaben, Mehrspieler, Spielstände, Bestenlisten und private Zugriffsregeln

- [ ] Paket app.lovable.nosypushup, Update mit vorhandener Signatur, APK und AAB auf Gerät testen

## Routen und Serververträge

- [ ] `src/routes/[.]lovable.oauth.consent.tsx` Route, /.lovable/oauth/consent, Consent

- [ ] `src/routes/[.mcp]/invoke-tool/$tool.ts` Route, /.mcp/invoke-tool/$tool

- [ ] `src/routes/[.mcp]/list-tools.ts` Route, /.mcp/list-tools

- [ ] `src/routes/[.well-known]/assetlinks[.]json.ts` SHA256_FINGERPRINTS, Route, /.well-known/assetlinks.json

- [ ] `src/routes/[.well-known]/oauth-protected-resource.ts` Route, /.well-known/oauth-protected-resource

- [ ] `src/routes/__root.tsx` NotFoundComponent, ErrorComponent, Route, StartScript, RootShell, RootComponent, profiles

- [ ] `src/routes/_authenticated/admin.tsx` Route, /_authenticated/admin, AdminOverview

- [ ] `src/routes/_authenticated/ai.tsx` Route, /_authenticated/ai, MiraPage

- [ ] `src/routes/_authenticated/alarm.tsx` Route, /_authenticated/alarm, AlarmPage

- [ ] `src/routes/_authenticated/alo-code.tsx` Route, /_authenticated/alo-code, AloCodeRoute

- [ ] `src/routes/_authenticated/areas.tsx` Route, /_authenticated/areas

- [ ] `src/routes/_authenticated/battle-league.tsx` Route, /_authenticated/battle-league, ELO, NO_LEAGUE, public_profiles, battles, BattleLeaguePage

- [ ] `src/routes/_authenticated/battle.$id.tsx` Route, /_authenticated/battle/$id, BattleArena, battles, battle_reps, public_profiles

- [ ] `src/routes/_authenticated/battle.index.tsx` Route, /_authenticated/battle/, battles, profiles, public_profiles, BattleLobby, battle_queue

- [ ] `src/routes/_authenticated/browser.tsx` Route, /_authenticated/browser

- [ ] `src/routes/_authenticated/cali-workout.$skillId.tsx` Route, /_authenticated/cali-workout/$skillId, CaliWorkoutRoute, DEFAULT_REST_S, CaliWorkoutScreen, CaliSession, profiles

- [ ] `src/routes/_authenticated/calisthenics.tsx` Route, /_authenticated/calisthenics, NO_TRAINING, profiles, workouts, CalisthenicsPage, REST_DAY_IDEAS, PlateauCard

- [ ] `src/routes/_authenticated/chat.tsx` Route, /_authenticated/chat, ChatPage

- [ ] `src/routes/_authenticated/clubs.tsx` Route, /_authenticated/clubs, ClubPrivacy, MyClubInvitations, TIERS, ClubFold, ClubsPage, club_members, clubs, club_posts

- [ ] `src/routes/_authenticated/coach.tsx` Route, /_authenticated/coach, STORAGE_KEY, QUESTIONS, REPORTS, Logged, CoachRoute, CoachChatPage

- [ ] `src/routes/_authenticated/dashboard.tsx` Route, /_authenticated/dashboard, DashboardRoute, View

- [ ] `src/routes/_authenticated/exercises.tsx` Route, /_authenticated/exercises, exercises, profiles, workouts, ExercisesPage

- [ ] `src/routes/_authenticated/games.tsx` GAMES, ChessPhotoAnalysis, Route, /_authenticated/games, GamesHub, GamesCatalog, Icon, GamesPlayer

- [ ] `src/routes/_authenticated/gta6.tsx` Route, /_authenticated/gta6, Gta6Page

- [ ] `src/routes/_authenticated/health.tsx` Route, /_authenticated/health, HealthOrigins, HEALTH_SECTION_TAB, HealthOverviewCards, HealthCompactHeader, HealthPage, health_entries, profiles, HealthSaveFeedback, HistoryNotice, Card, Input

- [ ] `src/routes/_authenticated/index.tsx` MarketplacePublishedAppViewer, MiraHandoff, Route, /_authenticated/, HOME_APP_GROUPS, HOME_ROUTE_GROUPS, HomeAppHub, HUB_APP_ICON_CLASS_NAME, HubAppIcon, HubGameAppIcon, HubAppIconContents, HubArtwork, MiraOverlayLauncher, Dashboard

- [ ] `src/routes/_authenticated/leaderboard.tsx` Route, /_authenticated/leaderboard, METRIC_LABEL, METRIC_UNIT, LeaderboardPage, friendships, public_profiles, Tab

- [ ] `src/routes/_authenticated/mira-agent.tsx` Route, /_authenticated/mira-agent, MiraAgentRoute

- [ ] `src/routes/_authenticated/mira-devices.tsx` Route, /_authenticated/mira-devices, MiraDevicesRoute

- [ ] `src/routes/_authenticated/postfach.tsx` Route, /_authenticated/postfach

- [ ] `src/routes/_authenticated/profile-page-impl.tsx` XpHistory, PROFILE_SETTINGS_COLS, PROFILE_TRAINING_COLS, NEEDS_PROFILE, ProfilePage, profiles, workouts, SettingsPageHeader, ProfileAvatar, ProfileSummaryCard, SettingsCategoryGroups, SettingsCategoryScreen, SettingsBlock, SettingsCategoryContent, SHORT_TUTORIALS, TUTORIAL_LOOKS, TutorialDirectory, Field, FeedbackPreview, CopyVersion, SettingProblem, ToggleRow

- [ ] `src/routes/_authenticated/profile.tsx` Route, /_authenticated/profile, ProfileSettingsHubRoute

- [ ] `src/routes/_authenticated/programs.tsx` Route, /_authenticated/programs, programs, program_days, user_programs, user_program_days, NO_PROGRAMS, ProgramsPage

- [ ] `src/routes/_authenticated/route.tsx` Route, /_authenticated, AuthenticatedLayout, CurrentAuthenticatedLayout

- [ ] `src/routes/_authenticated/run.tsx` Route, /_authenticated/run, RunDialog, RUN_LIMIT, NO_RUNS, runs, RunPage, profiles

- [ ] `src/routes/_authenticated/season.tsx` Route, /_authenticated/season, LEAGUES, NO_SEASON, seasons, shop_items, profiles, user_items, season_scores, SeasonHistory, SeasonPage

- [ ] `src/routes/_authenticated/settings.$category.tsx` Route, /_authenticated/settings/$category, ProfileSettingsCategoryRoute

- [ ] `src/routes/_authenticated/settings.apps.$appId.tsx` Route, /_authenticated/settings/apps/$appId, AppSettingsRoute

- [ ] `src/routes/_authenticated/shared.tsx` Route, /_authenticated/shared, SharedRoute

- [ ] `src/routes/_authenticated/tools.tsx` Studio, DARTS_TOOL, Route, /_authenticated/tools, AloToolsPage, Shelf, ToolButton

- [ ] `src/routes/_authenticated/training.tsx` Route, /_authenticated/training, TrainingPage

- [ ] `src/routes/_authenticated/workout.$exerciseId.tsx` Route, /_authenticated/workout/$exerciseId, MOTIVATIONAL, NOT_WAITING, MODE_LABEL, WorkoutScreen, exercises, profiles, workouts, Stat

- [ ] `src/routes/auth.tsx` AloFilm, TryAlo, Route, /auth, AuthPage, Field

- [ ] `src/routes/football.tsx` Route, /football, FootballPage, SportsLoading, SportsUnavailable, Matchdays

- [ ] `src/routes/marketplace.tsx` Route, /marketplace, MarketplacePage, MarketplaceGuestView, MarketplaceContent

- [ ] `src/routes/match.$matchId.tsx` Route, /match/$matchId, MatchPage, MatchMissing, MatchLoader, MatchDetails, Scoreboard, Events, MatchInfo

- [ ] `src/routes/mcp.ts` Route, /mcp

- [ ] `src/routes/sports.tsx` Route, /sports, DayBar, SportsPage

- [ ] `src/routes/u.$slug.tsx` Route, /u/$slug, Shell, PublicProfilePage, SeriesProgress, Stat

## Komponenten und Ansichten

- [ ] `src/components/AiCoachCard.tsx` AiCoachCard, workouts, profiles, PlanStat

- [ ] `src/components/AiProviderSettings.tsx` AiProviderSettings

- [ ] `src/components/AlarmMonitor.tsx` GlobalAlarmMonitor, AlarmMonitor

- [ ] `src/components/AloErrorBoundary.tsx` AloErrorBoundary

- [ ] `src/components/AloHomeLink.tsx` AloHomeLink

- [ ] `src/components/AloWebAppGuide.tsx` GUIDE_TOPICS, AloWebAppGuide

- [ ] `src/components/BadgeGallery.tsx` CATEGORIES, NO_ACHIEVEMENTS, NO_UNLOCKED, BadgeGallery, PersonalBadges

- [ ] `src/components/BattleFriendInvitationPanel.tsx` MODE_LABELS, BattleFriendInvitationPanel, AccountBattleFriendInvitationPanel

- [ ] `src/components/CaliCheckin.tsx` ENERGY_LABELS, SORENESS_LABELS, CaliCheckin

- [ ] `src/components/CaliLoadManager.tsx` TRAFFIC_COLORS, STRESS_PARTS, CaliLoadManager, StatPill

- [ ] `src/components/CallNetworkCheck.tsx` CallNetworkCheck

- [ ] `src/components/ChallengesPanel.tsx` challenges, user_challenges, ChallengesPanel

- [ ] `src/components/CoachPanel.tsx` CoachPanel, Value

- [ ] `src/components/DailyBriefingCard.tsx` DailyBriefingCard

- [ ] `src/components/DailyGoalEditor.tsx` DailyGoalEditor

- [ ] `src/components/DartsBoard.tsx` CENTER, PLAY_RADIUS, BULL_OUTER, BULL_INNER, TRIPLE_INNER, TRIPLE_OUTER, DOUBLE_INNER, SECTORS, DartsBoard

- [ ] `src/components/DartsDistanceStage.tsx` DartsDistanceStage

- [ ] `src/components/DartsMiniGame.tsx` DartsMiniGame, ScoreCard

- [ ] `src/components/DartsOnlineDuel.tsx` DartsOnlineDuel, ScoreCard

- [ ] `src/components/DartsThrowStage.tsx` DartsThrowStage

- [ ] `src/components/DashboardBattleCard.tsx` MODE_LABELS, SHOWN_BATTLES, REPS_LIMIT, BATTLES_LIMIT, DashboardBattleCard, profiles, battles, battle_reps, public_profiles

- [ ] `src/components/DashboardDayStatsCard.tsx` DashboardDayStatsCard

- [ ] `src/components/DashboardExtras.tsx` DashboardExtras

- [ ] `src/components/DashboardGamesCard.tsx` DashboardGamesCard

- [ ] `src/components/DashboardNewsCard.tsx` NEWS_LIMIT, NEWS_SHOWN, KIND_BADGE, DashboardNewsCard, postfach_items

- [ ] `src/components/DashboardNexusCard.tsx` PREVIEW_MAX, SHOWN_ROOMS, DashboardNexusCard

- [ ] `src/components/DashboardSuggestionsCard.tsx` HOME_SUGGESTION_APPS, FrequentApps, DashboardSuggestionsCard

- [ ] `src/components/DashboardTasksCard.tsx` INPUT_CLASS, TASK_FILTERS, DashboardTasksCard, AccountTasksCard

- [ ] `src/components/DashboardTimetableCard.tsx` INPUT_CLASS, DashboardTimetableCard, DashboardTimetableForAccount, TimetablePreview, TimetableEditor, TimetableRow

- [ ] `src/components/DashboardWeekCard.tsx` MAX_VISIBLE, DashboardWeekCard, AccountWeekCard

- [ ] `src/components/DesignStylePicker.tsx` DesignStylePicker

- [ ] `src/components/DesignView.tsx` DesignView

- [ ] `src/components/ErrorReportsPanel.tsx` PAGE_SIZE, FILTERS, ErrorReportsPanel, ReportRow

- [ ] `src/components/FavoriteStar.tsx` FavoriteStar

- [ ] `src/components/FriendActivity.tsx` FriendActivity, friendships, daily_stats

- [ ] `src/components/FriendsPanel.tsx` FriendsPanel, FriendRow, RowButton, IconButton, TabBtn, Empty, RetryMessage

- [ ] `src/components/GameChallenges.tsx` FIELD, GameChallenges

- [ ] `src/components/GymFriendInviteShare.tsx` GymFriendInviteShare

- [ ] `src/components/GymPartnerPanel.tsx` GymPartnerPanel, GymAccountPanel, Stats, GymHistory

- [ ] `src/components/GymVisitCalendar.tsx` WEEKDAYS, MIN_MONTH, GymVisitCalendar, GymVisitCalendarForAccount

- [ ] `src/components/HealthConnectPanel.tsx` HealthConnectPanel, Metric

- [ ] `src/components/HealthToolbox.tsx` HealthToolbox, AccountHealthToolbox

- [ ] `src/components/HomeAppMenuLayout.tsx` HomeAppMenuSidebar, HomeAppMenuLayout

- [ ] `src/components/MicroChallengeCard.tsx` MicroChallengeBonus, MicroChallengeCard, workouts

- [ ] `src/components/MiraMemoryPanel.tsx` MiraMemoryPanel, AccountMemoryPanel

- [ ] `src/components/MiraPhotoAttach.tsx` MiraPhotoAttach

- [ ] `src/components/MiraPowerPanel.tsx` MiraPowerPanel

- [ ] `src/components/MoodCheckin.tsx` LEVELS, MoodCheckin

- [ ] `src/components/NavigationLayoutPicker.tsx` NavigationLayoutPicker



- [ ] `src/components/NotificationSettings.tsx` push_subscriptions, NotificationToggleState, NotificationSettings

- [ ] `src/components/OfflineBanner.tsx` OfflineBanner

- [ ] `src/components/OnlineConnectRound.tsx` OnlineConnectRound

- [ ] `src/components/PersonalTrainingTools.tsx` PersonalTrainingTools, AccountTrainingTools

- [ ] `src/components/PersonalWeeklyChallenges.tsx` PersonalWeeklyChallenges

- [ ] `src/components/PrivateTournamentPanel.tsx` PrivateTournamentPanel, TournamentBody

- [ ] `src/components/PublicProfileSettings.tsx` PublicProfileSettings, profiles, PublicProfileForm

- [ ] `src/components/QuickActionsBar.tsx` ACTIONS, QuickActionsBar

- [ ] `src/components/ReadinessCard.tsx` ReadinessCard, ReadinessSummary

- [ ] `src/components/RecoveryCalendar.tsx` RecoveryCalendar, workouts

- [ ] `src/components/SettingsSection.tsx` SettingsSection, SportIcon

- [ ] `src/components/ShareCard.tsx` ShareCard

- [ ] `src/components/SleepDebtCard.tsx` SleepDebtCard

- [ ] `src/components/SmartRestTimer.tsx` SmartRestTimer

- [ ] `src/components/SmartwatchPanel.tsx` health_entries, SmartwatchPanel, Metric

- [ ] `src/components/SportPageIntro.tsx` SportPageIntro, SportSectionLabel

- [ ] `src/components/StandaloneAppShell.tsx` PublicIntro, StandaloneAppShell

- [ ] `src/components/StreakFreezeCard.tsx` StreakFreezeCard, Icon

- [ ] `src/components/ThemePicker.tsx` ThemePicker, ThemePickerContent

- [ ] `src/components/TopNav.tsx` GLOBAL_ITEMS, MIRA_TAB_APPS, MIRA_TAB, AppNavigation

- [ ] `src/components/TrainingDashboard.tsx` ActivityFeed, CoopChallenges, PROFILE_COLS, TrainingDashboard, exercises, profiles, health_entries, workouts, RingRow, Tile, ModeChip, PlanGoalNote

- [ ] `src/components/TrainingPathArt.tsx` TrainingPathArt

- [ ] `src/components/TrainingReview.tsx` TrainingReview

- [ ] `src/components/TrainingStudio.tsx` TrainingStudio

- [ ] `src/components/WaterTracker.tsx` WaterTracker

- [ ] `src/components/WeekPlanCard.tsx` FOCUS_LABEL, DAY_LABEL, WeekPlanCard

- [ ] `src/components/WeeklyReview.tsx` WeeklyReview, WeeklyReviewForAccount, workouts, ReviewStat

- [ ] `src/components/WeeklyStepsGoal.tsx` WeeklyStepsGoal

- [ ] `src/components/WeeklyVolumeCard.tsx` WEEKS_SHOWN, CHART_PLOT_WIDTH, BAR_GAP, WeeklyVolumeCard, workouts

- [ ] `src/components/WeightTrendCard.tsx` WeightTrendCard

- [ ] `src/components/WorkoutHistory.tsx` SEARCH_FROM, WorkoutHistory, workouts

- [ ] `src/components/WorkoutNotesPanel.tsx` PAGE_SIZE, WorkoutNotesPanel

- [ ] `src/components/admin/AloLeitstellePanel.tsx` PLAN_KEY, AloLeitstellePanel, AccountLeitstellePanel

- [ ] `src/components/admin/FeatureReleaseDigestPanel.tsx` FeatureReleaseDigestPanel

- [ ] `src/components/admin/LeitstelleChatPanel.tsx` LeitstelleChatPanel

- [ ] `src/components/admin/SharedApinexPanel.tsx` SharedApinexPanel

- [ ] `src/components/alarm/AlarmSky.tsx` AlarmSky

- [ ] `src/components/alarm/TimeWheel.tsx` TYPING_MS, TimeWheel

- [ ] `src/components/alo/AloArtwork.tsx` AloArtwork

- [ ] `src/components/alo/AloDay.tsx` AloDay

- [ ] `src/components/alo/AloDisclosureSummary.tsx` AloDisclosureSummary

- [ ] `src/components/alo/AloDockFolderEditor.tsx` AloDockFolderEditor

- [ ] `src/components/alo/AloDockGlider.tsx` AloDockGlider

- [ ] `src/components/alo/AloDockProfiles.tsx` AloDockProfiles

- [ ] `src/components/alo/AloEmptyState.tsx` EmptyIllustration, AloEmptyState

- [ ] `src/components/alo/AloFog.tsx` VERTEX, FRAGMENT, RISE_MS, LIFT_FRAME_MS, DRIFT_FRAME_MS, MAX_WIDTH, AloFog

- [ ] `src/components/alo/AloHorizon.tsx` AloHorizon, HorizonLand, MoonLand

- [ ] `src/components/alo/AloIsland.tsx` ControlCenter, AloIsland, Icon

- [ ] `src/components/alo/AloLineField.tsx` LineField, FieldLeft

- [ ] `src/components/alo/AloMobileShell.tsx` DockAppIcon, AppPicture, FolderPicture, CHATS_WITH_MIRA, AloMobileShell, AccountAloMobileShell

- [ ] `src/components/alo/AloPageSidebar.tsx` SidebarCommandContext, AloPageSidebar, AloPageMenu, AloPageSidebarTrigger

- [ ] `src/components/alo/AloPrivacy.tsx` AloPrivacy

- [ ] `src/components/alo/AloQuickMenu.tsx` Mira, Capture, Action

- [ ] `src/components/alo/AloRoutines.tsx` DAYS, Steps, AloRoutines

- [ ] `src/components/alo/AloStartFrame.tsx` DOCK_PLACES, AloStartFrame

- [ ] `src/components/alo/AloStatsCard.tsx` AloStatsCard, Direction

- [ ] `src/components/alo/AloSystemChrome.tsx` AloSystemChrome

- [ ] `src/components/alo/AloTaskChecklist.tsx` AloTaskChecklistProgress, AloTaskChecklist

- [ ] `src/components/alo/AloTaskConflict.tsx` Version, AloTaskConflict

- [ ] `src/components/alo/AloTaskDependency.tsx` AloTaskDependency

- [ ] `src/components/alo/AloTaskEstimate.tsx` AloTaskEstimate, AloTaskTimeFilter

- [ ] `src/components/alo/AloTaskHistoryFilter.tsx` AloTaskHistoryFilter

- [ ] `src/components/alo/AloTaskLink.tsx` AloTaskLink

- [ ] `src/components/alo/AloTaskPriority.tsx` AloTaskPriority

- [ ] `src/components/alo/AloTaskReminder.tsx` AloTaskReminder

- [ ] `src/components/alo/AloTaskSummary.tsx` AloTaskSummary

- [ ] `src/components/alo/AloTaskWaiting.tsx` AloTaskWaiting

- [ ] `src/components/alo/AloWorkspace.tsx` SharedLists, AREA_LABELS, WORKSPACE_LAST_TAB_KEY, TABS, MENU_LABELS, AloWorkspace, Today, AttachmentTextDetails, NoteTextReader, NoteTagEditor, Collections, Shortcuts

- [ ] `src/components/alo/AppIcon.tsx` AppIcon

- [ ] `src/components/alo/AppPageHeader.tsx` AppPageHeader

- [ ] `src/components/alo/ClubPlanningPanel.tsx` ClubPlanningPanel, club_posts

- [ ] `src/components/alo/ContentActionButton.tsx` CONTENT_ICON_ACTION_CLASS, ContentActionButton

- [ ] `src/components/alo/ContentActions.tsx` ContentActions

- [ ] `src/components/alo/ControlCenter.tsx` MODES, Items, Icon, Centre, ControlCenter

- [ ] `src/components/alo/CountUp.tsx` COUNT_MS, CountUp

- [ ] `src/components/alo/DaySummary.tsx` DaySummary

- [ ] `src/components/alo/DockAccountCloudStatus.tsx` DockAccountCloudStatus

- [ ] `src/components/alo/EmojiIcon.tsx` ICONS, EmojiIcon, Icon

- [ ] `src/components/alo/FocusModeCard.tsx` FocusModeCard

- [ ] `src/components/alo/GlobalSearch.tsx` SETTINGS_ALIASES, SETTINGS_CATEGORY_HITS, APP_SETTINGS_HITS, APP_CATEGORY_LABELS, APP_HITS, FOOTBALL_LEAGUE_HITS, SPORT_AREA_ROUTES, SPORT_AREA_KEYWORDS, SPORT_AREA_HITS, EXERCISE_HITS, PUBLIC_HITS, GlobalSearch, AccountGlobalSearch, programs, training_plans, messages

- [ ] `src/components/alo/HomeAppAccountSyncBridge.tsx` HomeAppAccountSyncBridge

- [ ] `src/components/alo/HorizonScenes.tsx` PeakLand, CityLand, STARS, FAR, MID, NEAR

- [ ] `src/components/alo/IslandParts.tsx` IslandClock

- [ ] `src/components/alo/KnowledgeLinks.tsx` KnowledgeLinks

- [ ] `src/components/alo/LazyPartNotice.tsx` LazyPartNotice

- [ ] `src/components/alo/LivePlan.tsx` LivePlan

- [ ] `src/components/alo/LoadProblem.tsx` SLOW_AFTER_MS, LoadProblem, LoadShapes, LoadPlace, LoadWaiting

- [ ] `src/components/alo/MiraContextControls.tsx` MiraContextControls, MiraContextControlsForAccount

- [ ] `src/components/alo/MiraHandoff.tsx` CHOICES, MiraHandoff, HandoffText

- [ ] `src/components/alo/MiraQuickDialog.tsx` MIRA_QUICK_COMMAND, MiraQuickDialog

- [ ] `src/components/alo/MiraRunwareResult.tsx` Picture, MiraRunwareResult

- [ ] `src/components/alo/MiraRunwareTools.tsx` MiraRunwareTools

- [ ] `src/components/alo/MiraSentData.tsx` OFF, MiraSentData

- [ ] `src/components/alo/MiraSources.tsx` MiraSources

- [ ] `src/components/alo/PersonalCalendar.tsx` CATEGORIES, VIEWS, WEEKDAYS, HOUR, PersonalCalendar, AccountCalendar, DayRow, DayPlan, PlanBlock, EntryForm

- [ ] `src/components/alo/PersonalTools.tsx` PersonalTools, FinancePanel, FlashcardsPanel

- [ ] `src/components/alo/PullToRefresh.tsx` PullToRefresh

- [ ] `src/components/alo/QuickCapture.tsx` CAPTURE_TEXT_LIMIT, CAPTURE_TITLE_LIMIT, QuickCapture, AccountQuickCapture

- [ ] `src/components/alo/RemoteControlPanel.tsx` RemoteControlPanel

- [ ] `src/components/alo/RemoteOpenButton.tsx` RemoteOpenButton

- [ ] `src/components/alo/RoomTools.tsx` RoomTools, AccountRoomTools, alo_room_tools, alo_room_votes

- [ ] `src/components/alo/RoomVoiceRecorder.tsx` RoomVoiceRecorder

- [ ] `src/components/alo/SearchCommands.tsx` PICTURES, CommandPicture, Picture, SearchCommands

- [ ] `src/components/alo/SharedInPage.tsx` STEPS, Nothing, SharedInPage

- [ ] `src/components/alo/SwipeRow.tsx` SwipeRow

- [ ] `src/components/alo/TodayOverviewCard.tsx` TodayOverviewCard, AccountTodayOverview

- [ ] `src/components/alo/TravelDiary.tsx` Recap, TravelDiary

- [ ] `src/components/alo/UndoBar.tsx` UndoBar

- [ ] `src/components/alo/VerifiedSeasonPass.tsx` VerifiedSeasonPass

- [ ] `src/components/alo/VoiceLevel.tsx` VoiceLevel, RecordingPlayback

- [ ] `src/components/alo/lazy-part.tsx` Part, Loaded, BackgroundPart

- [ ] `src/components/alo-code/AloCodeChanges.tsx` MAX_SHOWN_LINES, AloCodeChanges, ChangedFile

- [ ] `src/components/alo-code/AloCodePage.tsx` AloCodePage, Stages

- [ ] `src/components/alo-code/AloCodePublish.tsx` AloCodePublish, CHECK_STATES, Consent, AloCodeChecks

- [ ] `src/components/alo-code/AloCodeSettings.tsx` AloCodeSettings, Connected

- [ ] `src/components/alo-code/AloCodeSetup.tsx` SOURCES, RIGHTS, OwnServer, AloCodeSetup

- [ ] `src/components/alo-code/AloCodeSkills.tsx` AloCodeSkills

- [ ] `src/components/alo-code/RepositoryAccountStatus.tsx` KEY, RepositoryAccountStatus

- [ ] `src/components/browser/AloBrowser.tsx` EMPTY_PAGE, VIEWS, LIVE_PAGES, BROWSER_APP_LINKS, BrowserAppNavigation, KNOWN_SITES, AloBrowser

- [ ] `src/components/browser/BrowserLibrary.tsx` SECTIONS, BrowserLibrary

- [ ] `src/components/browser/BrowserMiraPanel.tsx` BrowserMiraPanel

- [ ] `src/components/browser/BrowserOmnibox.tsx` SOURCE_LABEL, BrowserOmnibox

- [ ] `src/components/browser/BrowserReader.tsx` BrowserReader

- [ ] `src/components/browser/BrowserSiteMark.tsx` BrowserSiteMark

- [ ] `src/components/browser/BrowserStart.tsx` QUICK_LINKS, BrowserStart, PlaceList

- [ ] `src/components/browser/BrowserTabOverview.tsx` BrowserTabOverview

- [ ] `src/components/browser/BrowserTabsIcon.tsx` BrowserTabsIcon

- [ ] `src/components/calisthenics/CaliSession.tsx` CaliStage, CaliRest, CaliSets, CaliDone

- [ ] `src/components/calisthenics/CaliSkillTree.tsx` CaliPaths, CaliSkillTree

- [ ] `src/components/calls/ActiveCallOverlay.tsx` ActiveCallOverlay

- [ ] `src/components/calls/CallProvider.tsx` CallsContext, INCOMING_POLL_MS, CallProvider, AccountCallProvider

- [ ] `src/components/calls/IncomingCallDialog.tsx` IncomingCallDialog

- [ ] `src/components/chat/LocalChatShell.tsx` BlockPerson, GroupTools, NewGroup, ReportContent, NO_REACTIONS, NO_PREVIEWS, IMAGE_ADDRESS_MS, AWAY_MS, PRESS_HINT_KEY, LocalChatShell, profiles, daily_stats, alo_room_tools, SR

- [ ] `src/components/chat/LocalGathering.tsx` Drop, BlindVote, LocalGathering

- [ ] `src/components/chat/MessageLinkEmbeds.tsx` VideoCover, TikTokEmbed, ExternalVideoEmbed, ImageLinkEmbed, MessageLinkEmbeds

- [ ] `src/components/chat/MiraNexusPanel.tsx` MiraNexusPanel

- [ ] `src/components/chat/NexusBlindVote.tsx` NexusBlindVote, AccountBlindVote

- [ ] `src/components/chat/NexusChatInfo.tsx` NexusChatInfo, Action

- [ ] `src/components/chat/NexusComposer.tsx` NexusComposer

- [ ] `src/components/chat/NexusFriendFeatures.tsx` FriendDmPicker, AttachImageButton, AttachFileButton, MessageFile, CallButtons, MessageImage, ImageLightbox

- [ ] `src/components/chat/NexusFriendGoals.tsx` NexusFriendGoals

- [ ] `src/components/chat/NexusHangout.tsx` Watch, NexusHangout

- [ ] `src/components/chat/NexusInboxRow.tsx` NexusInboxRow

- [ ] `src/components/chat/NexusMediaInventory.tsx` NexusMediaInventory

- [ ] `src/components/chat/NexusMessageEditor.tsx` NexusMessageEditor

- [ ] `src/components/chat/NexusMessageFavorites.tsx` NexusFavoriteButton, FavoriteButton, NexusFavoritesPanel, FavoritesPanelBody

- [ ] `src/components/chat/NexusMessageMenu.tsx` MARGIN, NexusMessageMenu

- [ ] `src/components/chat/NexusMessageRow.tsx` NexusMessageRow

- [ ] `src/components/chat/NexusPrivatePlans.tsx` NexusPrivatePlans

- [ ] `src/components/chat/NexusReplyPreview.tsx` NexusReplyPreview

- [ ] `src/components/chat/NexusSecretDrop.tsx` NexusSecretDrop, AccountSecretDrop

- [ ] `src/components/chat/NexusSharedPins.tsx` COLUMNS, NexusSharedPins, messages

- [ ] `src/components/chat/NexusText.tsx` NexusText

- [ ] `src/components/chat/NexusTogether.tsx` Duo, NexusTogether

- [ ] `src/components/chat/SharedInterests.tsx` SharedInterests

- [ ] `src/components/chess/ChessPhotoAnalysis.tsx` ChessPhotoAnalysis

- [ ] `src/components/chess/ChessPractice.tsx` ChessPractice, PracticeSession

- [ ] `src/components/clubs/ClubFeed.tsx` ReportContent, PLANS, PlanPost, Post, Composer, ClubFeed

- [ ] `src/components/compete/BattleArena.tsx` Face, Sides, Balance, WaitingRoom, Fight, FightResult

- [ ] `src/components/compete/BattleParts.tsx` OUTCOME_ICON, BattleSign, Picture, BattleMark, BattleRecord, FORMATS, BattleFormats, BattleSearch

- [ ] `src/components/compete/PersonAvatar.tsx` PersonAvatar

- [ ] `src/components/compete/RewardShop.tsx` Preview, RewardShop

- [ ] `src/components/compete/Standings.tsx` Standings, MyPlace

- [ ] `src/components/dashboard/DashboardGrid.tsx` LAYOUT_STORAGE_WARNING, LAYOUT_READ_WARNING, DashboardGrid

- [ ] `src/components/dashboard/LayoutBackup.tsx` BUTTON, LayoutBackup

- [ ] `src/components/devices/ConfirmStep.tsx` ConfirmStep

- [ ] `src/components/devices/DevicePairing.tsx` PLATFORMS, CopyButton, Code, DevicePairing

- [ ] `src/components/devices/DevicePermissions.tsx` GROUPS, DevicePermissions

- [ ] `src/components/devices/DeviceRemote.tsx` Answer, Part, Chips, Sound, CutNote, Programs, FolderChoice, Files, Input, System, DeviceRemote

- [ ] `src/components/film/AloFilm.tsx` AloFilm

- [ ] `src/components/film/FeatureIntro.tsx` SETTLE, Stage, Again, FeatureIntro, ToolIntro

- [ ] `src/components/film/IntroSettings.tsx` IntroSettings

- [ ] `src/components/film/PublicIntro.tsx` PublicIntro

- [ ] `src/components/film/scenes.tsx` Tick, Say, Rows, Tiles, Bars, Talk, Coach, Chat, Count, Health, Week, Duel, Score, Route, Sleep, Links, Alarm, Countdown, PageScene, Beat, Plates, Cards, Looks, Day, Coast, Start, SCENES, Scene, Part

- [ ] `src/components/friends/FriendCodeCard.tsx` FriendCodeCard

- [ ] `src/components/friends/FriendMinigamePanel.tsx` friend_minigame_rounds, FriendMinigamePanel

- [ ] `src/components/friends/FriendProfile.tsx` messages, FriendProfile, AccountFriendProfile

- [ ] `src/components/friends/FriendStatusPanel.tsx` friend_statuses, FriendStatusPanel

- [ ] `src/components/friends/PrivateFriendGroups.tsx` PrivateFriendGroups, GroupBody

- [ ] `src/components/friends/SharedRanking.tsx` SharedRanking, daily_stats

- [ ] `src/components/games/AxoBakeryLinks.tsx` LINKS, AxoBakeryLinks

- [ ] `src/components/games/GameCover.tsx` SCENES, GameCover

- [ ] `src/components/gta/Gta6Collections.tsx` Gta6Collections, GoalRow, OwnCollectibles

- [ ] `src/components/gta/Gta6Garage.tsx` Gta6Garage, OwnGarage, VehicleHistory

- [ ] `src/components/gta/Gta6GaragePhotoShelf.tsx` Photo, Gta6GaragePhotoShelf

- [ ] `src/components/gta/Gta6GaragePoster.tsx` Gta6GaragePoster

- [ ] `src/components/gta/Gta6Home.tsx` ProgressRing, Hero, Panel, Gta6Home

- [ ] `src/components/gta/Gta6Hub.tsx` Gta6Garage, Gta6Missions, Gta6MapPanel, Gta6Collections, Gta6Trophies, Gta6News, Gta6Hub

- [ ] `src/components/gta/Gta6Import.tsx` Gta6Import

- [ ] `src/components/gta/Gta6MapPanel.tsx` Gta6MapPanel, Markers

- [ ] `src/components/gta/Gta6Missions.tsx` Gta6Missions, PositionPicker, ChapterFold, OwnGoals

- [ ] `src/components/gta/Gta6News.tsx` Source, Gta6News

- [ ] `src/components/gta/Gta6Trophies.tsx` Cup, Gta6Trophies

- [ ] `src/components/gta/Gta6VehicleList.tsx` Gta6VehicleList

- [ ] `src/components/gta/LeonidaMap.tsx` LeonidaMap

- [ ] `src/components/gta/LeonidaScene.tsx` Palm, Hotel, CityScene, KeysScene, GellhornScene, Cruiser, LeonidaScene, Place

- [ ] `src/components/gta/PlaceExplorer.tsx` PlaceExplorer, Explorer, Icon

- [ ] `src/components/gta/VehicleArt.tsx` VehicleArt

- [ ] `src/components/gta/gta6-parts.tsx` SectionBanner, ChapterBar, Meter, CheckRow, Segments, SpoilerSwitch

- [ ] `src/components/health/HealthDay.tsx` HealthDay

- [ ] `src/components/health/HealthDayRings.tsx` HealthDayRings

- [ ] `src/components/health/HealthDays.tsx` MEASURES, LONG, SHORT, HealthDays

- [ ] `src/components/health/HealthToday.tsx` LEVELS, HealthToday

- [ ] `src/components/health/PersonalExtrasPanel.tsx` SLEEP_KEY, HABITS_KEY, WEIGHT_GOAL_KEY, REP_TESTS_KEY, PersonalExtrasPanel

- [ ] `src/components/health/SleepRecoveryOverview.tsx` SleepRecoveryOverview

- [ ] `src/components/health/SleepWeekChart.tsx` SleepWeekChart

- [ ] `src/components/health/WaterGlass.tsx` WaterGlass

- [ ] `src/components/health/WeekBloom.tsx` DAYS, workouts, WeekBloom

- [ ] `src/components/home/DayLine.tsx` PICTURES, SHOWN, DayLine, Picture

- [ ] `src/components/home/HomeDashboard.tsx` HOME_DASHBOARD_WIDGET_IDS, HOME_DASHBOARD_DEFAULT_LAYOUT, HERO_IMAGES, HomeDashboardHero, HomeDashboard

- [ ] `src/components/home/HomeLandscape.tsx` HomeLandscape

- [ ] `src/components/home/HomeLayoutCloudStatus.tsx` HomeLayoutCloudStatus

- [ ] `src/components/home/HomeWidgetPages.tsx` HomeWidgetPages, AccountWidgetPages

- [ ] `src/components/home/SpaceSwitch.tsx` ICONS, SpaceSwitch, Icon

- [ ] `src/components/marketplace/BlockEditor.tsx` BlockEditor

- [ ] `src/components/marketplace/FriendAppSharesSection.tsx` FriendAppSharesSection

- [ ] `src/components/marketplace/MarketplaceAppCatalog.tsx` CATEGORY_LABELS, DETAILS_FIRST, MarketplaceCollectionSidebar, MarketplaceAppCatalog, AccountMarketplaceAppCatalog, AppIcon, Icon, DiscoverCard, ListRow

- [ ] `src/components/marketplace/MarketplaceAppSurface.tsx` MarketplaceAppSurface

- [ ] `src/components/marketplace/MarketplaceAppTrial.tsx` MarketplaceAppTrial

- [ ] `src/components/marketplace/MarketplaceArcadeGames.tsx` THEMES, MarketplaceMemoryGame, MarketplaceReflexGame

- [ ] `src/components/marketplace/MarketplaceCalculator.tsx` MarketplaceCalculator

- [ ] `src/components/marketplace/MarketplaceConnectGame.tsx` MarketplaceConnectGame

- [ ] `src/components/marketplace/MarketplaceCustomApps.tsx` AuthoredPermissionList, MarketplaceCustomApps

- [ ] `src/components/marketplace/MarketplaceIcon.tsx` MARKETPLACE_ICON_COMPONENTS, MarketplaceIcon, Icon

- [ ] `src/components/marketplace/MarketplaceManifestView.tsx` MarketplaceManifestView, MarketplaceChecklistView, MarketplaceEntryLogView, MarketplaceQuizGameView

- [ ] `src/components/marketplace/MarketplaceMazeGame.tsx` MarketplaceMazeGame

- [ ] `src/components/marketplace/MarketplacePublishedAppViewer.tsx` MarketplacePublishedAppViewer

- [ ] `src/components/marketplace/MarketplaceTimerView.tsx` MarketplaceTimerView

- [ ] `src/components/marketplace/MiraMarketplaceDraftPreview.tsx` MiraMarketplaceDraftPreview

- [ ] `src/components/mira/AloConnect.tsx` AloConnect

- [ ] `src/components/mira/AskMiraButton.tsx` ASK_MIRA, AskMiraButton

- [ ] `src/components/mira/MiraActionCard.tsx` ICONS, MiraActionCard, Frame, Icon, OpenPlace, MiraSaveCard, MiraToolCard, MiraWorkoutCard, MiraTourCard

- [ ] `src/components/mira/MiraActions.tsx` MiraActions, Actions

- [ ] `src/components/mira/MiraActivities.tsx` MiraActivities

- [ ] `src/components/mira/MiraActivityLog.tsx` MiraActivityLog

- [ ] `src/components/mira/MiraAiSettingsScreen.tsx` MiraAiSettingsScreen

- [ ] `src/components/mira/MiraAnswerActions.tsx` MiraAnswerActions

- [ ] `src/components/mira/MiraAnswerText.tsx` MAX_WORD_STEP, MiraCopyExcerpt, MiraAnswerQuote, MiraAnswerCode, Toolbar, MiraAnswerTable, MiraAnswerText, Heading, List, Icon

- [ ] `src/components/mira/MiraAppSettingsControls.tsx` MemorySettings, AgentSettings, AloCodeSettings, MiraAppSettingsControls

- [ ] `src/components/mira/MiraAttachments.tsx` MiraAttachmentPicker, MiraAttachmentPolicy, LocalPreview, MiraAttachmentPreview

- [ ] `src/components/mira/MiraBuildStage.tsx` WirePart, MiraBuildStage, MiraBuildSteps

- [ ] `src/components/mira/MiraCompanion.tsx` MiraPetNameEditor, STATUS_LABELS, MiraCompanionHeader, MiraCompanionStatus

- [ ] `src/components/mira/MiraConnectorCatalog.tsx` MiraConnectorCatalog, MiraConnectorList, Icon

- [ ] `src/components/mira/MiraConversationActivity.tsx` MiraConversationActivity

- [ ] `src/components/mira/MiraConversationReview.tsx` MiraConversationReview

- [ ] `src/components/mira/MiraCreating.tsx` DOING, MiraCanvas, MiraCreating

- [ ] `src/components/mira/MiraDayReportCard.tsx` MiraDayReportCard

- [ ] `src/components/mira/MiraDevicesPage.tsx` EMPTY_SNAPSHOT, PICTURES, SETTLE_MS, PAIRING_LOOK_MS, MiraDevicesPage, Picture, Welcome, Device, Screen, KINDS, STATES, ActivityRow

- [ ] `src/components/mira/MiraDocumentWorkspace.tsx` MiraDocumentWorkspace

- [ ] `src/components/mira/MiraFolders.tsx` 

- [ ] `src/components/mira/MiraFollowupSuggestions.tsx` MiraFollowupSuggestions

- [ ] `src/components/mira/MiraGallery.tsx` MiraGallery

- [ ] `src/components/mira/MiraGeneratingIndicator.tsx` SHOW_SECONDS_AFTER, MiraGeneratingIndicator

- [ ] `src/components/mira/MiraGithubRepository.tsx` MiraGithubRepository

- [ ] `src/components/mira/MiraHomeLeitstelleLink.tsx` MiraHomeLeitstelleLink

- [ ] `src/components/mira/MiraInteractiveCard.tsx` MiraInteractiveCard

- [ ] `src/components/mira/MiraJumpToEnd.tsx` MiraJumpToEnd

- [ ] `src/components/mira/MiraLocal.tsx` MiraLocal

- [ ] `src/components/mira/MiraMark.tsx` MiraMark

- [ ] `src/components/mira/MiraMarketplaceDraftsPanel.tsx` MiraMarketplaceDraftsPanel

- [ ] `src/components/mira/MiraMascot.tsx` MiraMascot, MascotFace, PixelArt, OrbitArt, NovaArt

- [ ] `src/components/mira/MiraMemoryConsent.tsx` MiraMemoryConsent

- [ ] `src/components/mira/MiraModelField.tsx` MiraModelField

- [ ] `src/components/mira/MiraModes.tsx` MODES, Working, MiraModes

- [ ] `src/components/mira/MiraPersonalAppsPanel.tsx` MiraPersonalAppsPanel

- [ ] `src/components/mira/MiraPersonalTemplates.tsx` MiraPersonalTemplates

- [ ] `src/components/mira/MiraPetSettings.tsx` MiraPetSettings

- [ ] `src/components/mira/MiraPlayground.tsx` MiraPlayground, PlaygroundBody, AccessNotice, PlaygroundInstall, PlaygroundVersions

- [ ] `src/components/mira/MiraPointerActivityCard.tsx` MiraPointerActivityCard

- [ ] `src/components/mira/MiraPointerOverlay.tsx` MiraPointerOverlay

- [ ] `src/components/mira/MiraProgressiveAnswer.tsx` SETTLE_MS, WORD_LIMIT, MiraProgressiveAnswer

- [ ] `src/components/mira/MiraReminderCard.tsx` MiraReminderCard

- [ ] `src/components/mira/MiraReplyPreferences.tsx` MiraReplyPreferences

- [ ] `src/components/mira/MiraSaveTrainingPlan.tsx` MiraSaveTrainingPlan

- [ ] `src/components/mira/MiraSelection.tsx` LIMIT, MiraSelection

- [ ] `src/components/mira/MiraSkillMenu.tsx` MiraSkillMenu, Icon

- [ ] `src/components/mira/MiraSpark.tsx` MiraSpark

- [ ] `src/components/mira/MiraSpeechPrivacySettings.tsx` MiraSpeechPrivacySettings

- [ ] `src/components/mira/MiraStable.tsx` MiraStable

- [ ] `src/components/mira/MiraTemporaryNotice.tsx` MiraTemporaryNotice

- [ ] `src/components/mira/MiraTurn.tsx` HOLD_MS, MOVE_LIMIT, MiraTurn, MiraQuestion

- [ ] `src/components/mira/MiraUnanswered.tsx` MiraUnanswered

- [ ] `src/components/mira/MiraUsageSummary.tsx` MiraUsageSummary

- [ ] `src/components/mira/MiraVision.tsx` MiraVision

- [ ] `src/components/mira/MiraVisualAnswerCard.tsx` MiraVisualAnswerCard, MetricGrid, BarChart, ListCard, TranslatePair, DONUT_SHADES, DonutChart, ComparisonTable, StepsCard

- [ ] `src/components/mira/MiraVoiceButton.tsx` MiraVoiceButton

- [ ] `src/components/mira/MiraVoiceChatDialog.tsx` MiraVoiceChatDialog

- [ ] `src/components/mira/MiraVoiceConversationDialog.tsx` STATUS, MiraVoiceConversationDialog, MicIcon

- [ ] `src/components/mira/MiraVoiceOrb.tsx` MiraVoiceOrb

- [ ] `src/components/mira/MiraVoiceSettings.tsx` SAMPLE, MiraVoiceSettings

- [ ] `src/components/mira/MiraVoiceTranscript.tsx` MiraVoiceTranscript, Words, Spoken

- [ ] `src/components/mira/MiraWebActivityCard.tsx` MiraWebActivityCard

- [ ] `src/components/mira/PetCard.tsx` PetCard, PetCheer

- [ ] `src/components/mira/SoftPets.tsx` PETS, SoftPet, Face, Scarf

- [ ] `src/components/mira/StudioInbox.tsx` StudioInbox

- [ ] `src/components/mira/StudioProject.tsx` StudioProject

- [ ] `src/components/mira/SuperAiPage.tsx` MiraPlayground, MiraGreeting, MiraStarterSuggestions, MiraInlineDictationControls, MiraInlineDictationPreview, SuperAiPage, MiraComposerTools, IconBtn, SmallAction

- [ ] `src/components/mira-agent/AgentSavedTasks.tsx` AgentSavedTasks

- [ ] `src/components/mira-agent/AgentSettings.tsx` ACCESS, AgentSettings

- [ ] `src/components/mira-agent/AgentTurnView.tsx` AgentTurnView, Plan, ReportButtons, CodeTask

- [ ] `src/components/mira-agent/MiraAgentPage.tsx` MiraAgentPage

- [ ] `src/components/postfach/BattleInvitationPopup.tsx` MODE_LABELS, BattleInvitationPopup

- [ ] `src/components/postfach/PostfachBell.tsx` PostfachBell

- [ ] `src/components/postfach/PostfachFilterBar.tsx` ICONS, PostfachFilterBar, Icon, PostfachEmpty

- [ ] `src/components/postfach/PostfachItemBody.tsx` PostfachItemBody

- [ ] `src/components/postfach/PostfachItemCard.tsx` PostfachItemCard

- [ ] `src/components/postfach/PostfachItemTitle.tsx` PostfachItemTitle

- [ ] `src/components/postfach/PostfachPage.tsx` PostfachPage, PostfachGuestOverview, SmallButton

- [ ] `src/components/postfach/PostfachProvider.tsx` INITIAL_SYNC_STATUS, PostfachContext, EMPTY, POLL_MS, PostfachProvider

- [ ] `src/components/profile/LifeBadge.tsx` METALS, LifeBadge, Icon

- [ ] `src/components/profile/ProfileHero.tsx` BANNERS, NO_STORAGE, ProfileHero

- [ ] `src/components/programs/ProgramCards.tsx` ProgramCards

- [ ] `src/components/programs/ProgramRun.tsx` DayFigure, TodaySets, ProgramRun

- [ ] `src/components/run/RunDialog.tsx` runs, RunDialog

- [ ] `src/components/run/RunHistory.tsx` FIRST, MORE, RunBestList, RunList

- [ ] `src/components/run/RunReport.tsx` RunReport

- [ ] `src/components/run/RunRoute.tsx` BOX, RunRoute

- [ ] `src/components/run/RunSplits.tsx` RunSplits

- [ ] `src/components/run/RunWeeks.tsx` RunWeeks

- [ ] `src/components/settings/AndroidLauncherShortcuts.tsx` AndroidLauncherShortcuts

- [ ] `src/components/settings/AppSettingsGear.tsx` AppSettingsGear

- [ ] `src/components/settings/AppSettingsPage.tsx` AppSettingsPage, MiraSettingsRoute, AppSettingsHeader, SettingsBlock, BACK_TO, AppSettingsBackLink

- [ ] `src/components/settings/AppsSettingsList.tsx` APPS, AppsSettingsList

- [ ] `src/components/settings/GameMenuPreferencesPanel.tsx` GameMenuPreferencesPanel

- [ ] `src/components/settings/GameSettingsPage.tsx` GameSettingsPage

- [ ] `src/components/settings/LocalDataPanel.tsx` TEXT_SCALES, MOTION_OPTIONS, EFFECTS_OPTIONS, CONTRAST_OPTIONS, Section, LocalDataPanel

- [ ] `src/components/settings/MenuAccentPicker.tsx` MenuAccentPicker

- [ ] `src/components/settings/PrivateGameSettingsBridge.tsx` PrivateGameSettingsBridge

- [ ] `src/components/settings/SecurityCenterPanel.tsx` SocialPrivacy, AccountDevices, Devices, Section, SecurityCenterPanel, AccountSecurityCenter

- [ ] `src/components/settings/SettingsActionsSidebar.tsx` SettingsActionsSidebar

- [ ] `src/components/settings/SettingsCategoryRow.tsx` CATEGORY_ICONS, CategoryIcon, Icon, SettingsCategoryRow

- [ ] `src/components/settings/SettingsFlow.tsx` SettingsFlow

- [ ] `src/components/settings/SettingsFold.tsx` SHOW_WINDOW, BackCloses, SettingsFold

- [ ] `src/components/settings/SettingsPieces.tsx` SettingsCover, SettingsIcon, SettingsPlace

- [ ] `src/components/settings/SignOutOtherDevices.tsx` SignOutOtherDevices

- [ ] `src/components/social/AccountDevices.tsx` AccountDevices, AccountDeviceList

- [ ] `src/components/social/ActivityFeed.tsx` PAGE, AUDIENCE, ActivityFeed, AccountActivityFeed, workouts

- [ ] `src/components/social/AppRating.tsx` AppRating

- [ ] `src/components/social/ChatSocial.tsx` BlockPerson, ROLE, GroupTools, NewGroup

- [ ] `src/components/social/ClubPrivacy.tsx` ClubPrivacy

- [ ] `src/components/social/ContentReports.tsx` KIND, STATUS, ContentReports

- [ ] `src/components/social/CoopChallenges.tsx` EXERCISES, CoopChallenges

- [ ] `src/components/social/FriendActivityComparison.tsx` FriendActivityComparison, AccountComparison

- [ ] `src/components/social/FriendActivityConsent.tsx` FriendActivityConsent

- [ ] `src/components/social/FriendActivitySummary.tsx` FriendActivitySummary, AccountFriendActivitySummary

- [ ] `src/components/social/GameCloudSave.tsx` GameCloudSave, GameCloudSaveContent

- [ ] `src/components/social/HealthOrigins.tsx` HealthOrigins

- [ ] `src/components/social/MicroChallengeBonus.tsx` MicroChallengeBonus

- [ ] `src/components/social/ReportContent.tsx` ReportContent

- [ ] `src/components/social/SharedLists.tsx` REFRESH_MS, SharedLists

- [ ] `src/components/social/SocialArea.tsx` SocialArea

- [ ] `src/components/social/SocialPrivacy.tsx` SHARING, SocialPrivacy, ClubInvitations, MyClubInvitations

- [ ] `src/components/social/XpHistory.tsx` PAGE, XpHistory

- [ ] `src/components/social/parts.tsx` BUTTON, STRONG_BUTTON, FIELD, SocialState, ConfirmButton, FriendChecks, FriendPick

- [ ] `src/components/sports/MatchStatistics.tsx` StatisticRow, MatchStatistics

- [ ] `src/components/sports/SportsMira.tsx` MiraCard, MiraMatchCard, MiraLeagueCard

- [ ] `src/components/sports/SportsParts.tsx` TeamBadge, CompetitionMark, FavoriteStar, SportsMatchRow, SportsMatchCard, Chevron, RESULT_NAMES, SportsForm, CompetitionNav, SportsSources

- [ ] `src/components/sports/StandingsTable.tsx` VIEWS, StandingsTable, Column

- [ ] `src/components/start/TryAlo.tsx` PARTS, GOAL, MEALS, PETS, LATER, TryAlo

- [ ] `src/components/studio/Connection.tsx` Connection, Check

- [ ] `src/components/studio/Daily.tsx` Daily, Study, Cook, Unreadable, Recipe, ValidRecipe, Scores, Match, ValidMatch

- [ ] `src/components/studio/Media.tsx` PICTURES, Media, Pdf, SHAPES, ImageEditor, Codes, CleanText

- [ ] `src/components/studio/Notebook.tsx` WORDS, Notebook, Checklist

- [ ] `src/components/studio/Sketch.tsx` PENS, STEPS, Sketch

- [ ] `src/components/studio/Studio.tsx` Studio, LOCAL, Screen

- [ ] `src/components/studio/StudioParts.tsx` FilePick, NewEntry, DeleteButton, SavedFile

- [ ] `src/components/tools/AloToolHost.tsx` PARTS, AloToolHost, Icon, Part

- [ ] `src/components/tools/ArcadeGames.tsx` React3, Timing, PAD_NAMES, Memory, ROUND_SECONDS, Clock, Sums, Odd, Questions, Quiz, Logic

- [ ] `src/components/tools/ArcadeTool.tsx` ArcadeTool, Game, DuelTool, Score, Rounds, Friends

- [ ] `src/components/tools/BossArt.tsx` Eyes, DRAWINGS, BossArt

- [ ] `src/components/tools/BossTool.tsx` BossTool, Fight

- [ ] `src/components/tools/CapsuleTool.tsx` CapsuleTool, Letter

- [ ] `src/components/tools/DailyTools.tsx` ShoppingTool, CountdownTool, MOODS, DiaryTool

- [ ] `src/components/tools/FoodTool.tsx` NUTRIENTS, FoodTool, Sum, FoodRow, OwnFood, Week

- [ ] `src/components/tools/FriendPaste.tsx` FriendPaste

- [ ] `src/components/tools/HealthTools.tsx` PARTS, BodyTool, SleepFitTool, workouts, health_entries

- [ ] `src/components/tools/LifeSourceNotice.tsx` LifeSourceNotice

- [ ] `src/components/tools/LifeTool.tsx` Web, Icon, LifeTool

- [ ] `src/components/tools/MuscleTool.tsx` MuscleTool

- [ ] `src/components/tools/RaceTool.tsx` KINDS, RaceTool, Running, Icon

- [ ] `src/components/tools/SchoolTools.tsx` WEIGHTS, GradesTool, EXAMPLE, CardsTool, FreeTimeTool

- [ ] `src/components/tools/SpacesTool.tsx` SpacesTool

- [ ] `src/components/tools/ToolKit.tsx` NumberField, Choice, Big, RemoveButton, Trend

- [ ] `src/components/tools/ToolRow.tsx` ToolRow, Icon

- [ ] `src/components/tools/TrainingTools.tsx` LIFTS, StrengthRankCard, health_entries, RANGES, NextSet, MaxTool, BARS, PlatesTool, WarmupTool, BEATS, MetronomeTool

- [ ] `src/components/tools/UniverseTool.tsx` ICONS, APPS, UniverseTool, Icon

- [ ] `src/components/tools/WheelTool.tsx` SPIN, WheelTool, profiles

- [ ] `src/components/tools/WorldTool.tsx` SHAPES, Island, WorldTool, Icon

- [ ] `src/components/training/ActivityCalendar.tsx` DAYS, NAMES, UNITS, ActivityCalendar

- [ ] `src/components/training/EffortPanel.tsx` EFFORT, EffortPanel

- [ ] `src/components/training/ExerciseFigure.tsx` STAND, CROUCH, LONG, JUMP, FIGURES, Move, ExerciseFigure

- [ ] `src/components/training/ExerciseLibrary.tsx` COUNTED_BY, Best, Next, ExerciseCard, ExerciseLibrary

- [ ] `src/components/training/ExerciseStage.tsx` ExerciseStage

- [ ] `src/components/training/GhostTrack.tsx` GhostTrack

- [ ] `src/components/training/RecordHistory.tsx` RecordHistory, workouts

- [ ] `src/components/training/SetList.tsx` SetList

- [ ] `src/components/training/TodayPlan.tsx` MODES, TodayPlan

- [ ] `src/components/training/TrainingActionsSidebar.tsx` TRAINING_NAV_ITEMS, TrainingActionsSidebar

- [ ] `src/components/training/WorkoutLog.tsx` SHORT, ExerciseChips, WorkoutWeek, Ask, FIRST_DAYS, WorkoutDays

- [ ] `src/components/training/WorkoutResult.tsx` WorkoutResult

- [ ] `src/components/training/WorkoutRing.tsx` WorkoutRing

- [ ] `src/components/tutorial/Dawn.tsx` Dawn

- [ ] `src/components/tutorial/FirstSteps.tsx` MODES, PLACES, STARTS, TITLES, FirstSteps

- [ ] `src/components/tutorial/TutorialOverlay.tsx` CARD_WIDTH, CARD_HEIGHT_ESTIMATE, EDGE_PADDING, TutorialOverlay, AccountTour

- [ ] `src/components/ui/accordion.tsx` Accordion, AccordionItem, AccordionTrigger, AccordionContent

- [ ] `src/components/ui/alert-dialog.tsx` AlertDialog, AlertDialogTrigger, AlertDialogPortal, AlertDialogOverlay, AlertDialogContent, AlertDialogHeader, AlertDialogFooter, AlertDialogTitle, AlertDialogDescription, AlertDialogAction, AlertDialogCancel

- [ ] `src/components/ui/alert.tsx` Alert, AlertTitle, AlertDescription

- [ ] `src/components/ui/aspect-ratio.tsx` AspectRatio

- [ ] `src/components/ui/avatar.tsx` Avatar, AvatarImage, AvatarFallback

- [ ] `src/components/ui/badge.tsx` Badge

- [ ] `src/components/ui/breadcrumb.tsx` Breadcrumb, BreadcrumbList, BreadcrumbItem, BreadcrumbLink, Comp, BreadcrumbPage, BreadcrumbSeparator, BreadcrumbEllipsis

- [ ] `src/components/ui/button.tsx` Button, Comp

- [ ] `src/components/ui/calendar.tsx` Calendar, CalendarDayButton

- [ ] `src/components/ui/card.tsx` Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter

- [ ] `src/components/ui/carousel.tsx` CarouselContext, Carousel, CarouselContent, CarouselItem, CarouselPrevious, CarouselNext

- [ ] `src/components/ui/chart.tsx` THEMES, ChartContext, ChartContainer, ChartStyle, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent

- [ ] `src/components/ui/checkbox.tsx` Checkbox

- [ ] `src/components/ui/collapsible.tsx` Collapsible, CollapsibleTrigger, CollapsibleContent

- [ ] `src/components/ui/command.tsx` Command, CommandDialog, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandSeparator, CommandItem, CommandShortcut

- [ ] `src/components/ui/context-menu.tsx` ContextMenu, ContextMenuTrigger, ContextMenuGroup, ContextMenuPortal, ContextMenuSub, ContextMenuRadioGroup, ContextMenuSubTrigger, ContextMenuSubContent, ContextMenuContent, ContextMenuItem, ContextMenuCheckboxItem, ContextMenuRadioItem, ContextMenuLabel, ContextMenuSeparator, ContextMenuShortcut

- [ ] `src/components/ui/dialog.tsx` Dialog, DialogTrigger, DialogPortal, DialogClose, DialogOverlay, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription

- [ ] `src/components/ui/drawer.tsx` Drawer, DrawerTrigger, DrawerPortal, DrawerClose, DrawerOverlay, DrawerContent, DrawerHeader, DrawerFooter, DrawerTitle, DrawerDescription

- [ ] `src/components/ui/dropdown-menu.tsx` DropdownMenu, DropdownMenuTrigger, DropdownMenuGroup, DropdownMenuPortal, DropdownMenuSub, DropdownMenuRadioGroup, DropdownMenuSubTrigger, DropdownMenuSubContent, DropdownMenuContent, DropdownMenuItem, DropdownMenuCheckboxItem, DropdownMenuRadioItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuShortcut

- [ ] `src/components/ui/form.tsx` Form, FormFieldContext, FormField, FormItemContext, FormItem, FormLabel, FormControl, FormDescription, FormMessage

- [ ] `src/components/ui/hover-card.tsx` HoverCard, HoverCardTrigger, HoverCardContent

- [ ] `src/components/ui/input-otp.tsx` InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator

- [ ] `src/components/ui/input.tsx` Input

- [ ] `src/components/ui/label.tsx` Label

- [ ] `src/components/ui/menubar.tsx` MenubarMenu, MenubarGroup, MenubarPortal, MenubarRadioGroup, MenubarSub, Menubar, MenubarTrigger, MenubarSubTrigger, MenubarSubContent, MenubarContent, MenubarItem, MenubarCheckboxItem, MenubarRadioItem, MenubarLabel, MenubarSeparator, MenubarShortcut

- [ ] `src/components/ui/navigation-menu.tsx` NavigationMenu, NavigationMenuList, NavigationMenuItem, NavigationMenuTrigger, NavigationMenuContent, NavigationMenuLink, NavigationMenuViewport, NavigationMenuIndicator

- [ ] `src/components/ui/pagination.tsx` Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationPrevious, PaginationNext, PaginationEllipsis

- [ ] `src/components/ui/popover.tsx` Popover, PopoverTrigger, PopoverAnchor, PopoverContent

- [ ] `src/components/ui/progress.tsx` Progress

- [ ] `src/components/ui/radio-group.tsx` RadioGroup, RadioGroupItem

- [ ] `src/components/ui/resizable.tsx` ResizablePanelGroup, ResizablePanel, ResizableHandle

- [ ] `src/components/ui/scroll-area.tsx` ScrollArea, ScrollBar

- [ ] `src/components/ui/select.tsx` Select, SelectGroup, SelectValue, SelectTrigger, SelectScrollUpButton, SelectScrollDownButton, SelectContent, SelectLabel, SelectItem, SelectSeparator

- [ ] `src/components/ui/separator.tsx` Separator

- [ ] `src/components/ui/sheet.tsx` Sheet, SheetTrigger, SheetClose, SheetPortal, SheetOverlay, SheetContent, SheetHeader, SheetFooter, SheetTitle, SheetDescription

- [ ] `src/components/ui/sidebar-tooltip.tsx` SidebarTooltip

- [ ] `src/components/ui/sidebar.tsx` SIDEBAR_COOKIE_NAME, SIDEBAR_COOKIE_MAX_AGE, SIDEBAR_WIDTH, SIDEBAR_WIDTH_MOBILE, SIDEBAR_WIDTH_ICON, SIDEBAR_KEYBOARD_SHORTCUT, SidebarTooltip, SidebarContext, SidebarProvider, Sidebar, SidebarTrigger, SidebarRail, SidebarInset, SidebarInput, SidebarHeader, SidebarFooter, SidebarSeparator, SidebarContent, SidebarGroup, SidebarGroupLabel, Comp, SidebarGroupAction, SidebarGroupContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarMenuAction, SidebarMenuBadge, SidebarMenuSkeleton, SidebarMenuSub, SidebarMenuSubItem, SidebarMenuSubButton

- [ ] `src/components/ui/skeleton.tsx` Skeleton

- [ ] `src/components/ui/slider.tsx` Slider

- [ ] `src/components/ui/sonner.tsx` Toaster

- [ ] `src/components/ui/switch.tsx` Switch

- [ ] `src/components/ui/table.tsx` Table, TableHeader, TableBody, TableFooter, TableRow, TableHead, TableCell, TableCaption

- [ ] `src/components/ui/tabs.tsx` Tabs, TabsList, TabsTrigger, TabsContent

- [ ] `src/components/ui/textarea.tsx` Textarea

- [ ] `src/components/ui/toggle-group.tsx` ToggleGroupContext, ToggleGroup, ToggleGroupItem

- [ ] `src/components/ui/toggle.tsx` Toggle

- [ ] `src/components/ui/tooltip.tsx` TooltipProvider, Tooltip, TooltipTrigger, TooltipContent

- [ ] `src/components/work/WorkChat.tsx` PLACES, WorkSettingsLink, WorkChat, WorkMenu, WorkAsk

- [ ] `src/components/work/WorkNow.tsx` SHOWN_STEPS, WorkNow, Elapsed

- [ ] `src/components/work/WorkSteps.tsx` ICONS, PathText, WorkStepList, Icon, WorkSteps

- [ ] `src/hooks/use-mobile.tsx` MOBILE_BREAKPOINT

- [ ] `src/router.tsx` 

- [ ] `src/routes/[.]lovable.oauth.consent.tsx` Route, /.lovable/oauth/consent, Consent

- [ ] `src/routes/__root.tsx` NotFoundComponent, ErrorComponent, Route, StartScript, RootShell, RootComponent, profiles

- [ ] `src/routes/_authenticated/admin.tsx` Route, /_authenticated/admin, AdminOverview

- [ ] `src/routes/_authenticated/ai.tsx` Route, /_authenticated/ai, MiraPage

- [ ] `src/routes/_authenticated/alarm.tsx` Route, /_authenticated/alarm, AlarmPage

- [ ] `src/routes/_authenticated/alo-code.tsx` Route, /_authenticated/alo-code, AloCodeRoute

- [ ] `src/routes/_authenticated/areas.tsx` Route, /_authenticated/areas

- [ ] `src/routes/_authenticated/battle-league.tsx` Route, /_authenticated/battle-league, ELO, NO_LEAGUE, public_profiles, battles, BattleLeaguePage

- [ ] `src/routes/_authenticated/battle.$id.tsx` Route, /_authenticated/battle/$id, BattleArena, battles, battle_reps, public_profiles

- [ ] `src/routes/_authenticated/battle.index.tsx` Route, /_authenticated/battle/, battles, profiles, public_profiles, BattleLobby, battle_queue

- [ ] `src/routes/_authenticated/browser.tsx` Route, /_authenticated/browser

- [ ] `src/routes/_authenticated/cali-workout.$skillId.tsx` Route, /_authenticated/cali-workout/$skillId, CaliWorkoutRoute, DEFAULT_REST_S, CaliWorkoutScreen, CaliSession, profiles

- [ ] `src/routes/_authenticated/calisthenics.tsx` Route, /_authenticated/calisthenics, NO_TRAINING, profiles, workouts, CalisthenicsPage, REST_DAY_IDEAS, PlateauCard

- [ ] `src/routes/_authenticated/chat.tsx` Route, /_authenticated/chat, ChatPage

- [ ] `src/routes/_authenticated/clubs.tsx` Route, /_authenticated/clubs, ClubPrivacy, MyClubInvitations, TIERS, ClubFold, ClubsPage, club_members, clubs, club_posts

- [ ] `src/routes/_authenticated/coach.tsx` Route, /_authenticated/coach, STORAGE_KEY, QUESTIONS, REPORTS, Logged, CoachRoute, CoachChatPage

- [ ] `src/routes/_authenticated/dashboard.tsx` Route, /_authenticated/dashboard, DashboardRoute, View

- [ ] `src/routes/_authenticated/exercises.tsx` Route, /_authenticated/exercises, exercises, profiles, workouts, ExercisesPage

- [ ] `src/routes/_authenticated/games.tsx` GAMES, ChessPhotoAnalysis, Route, /_authenticated/games, GamesHub, GamesCatalog, Icon, GamesPlayer

- [ ] `src/routes/_authenticated/gta6.tsx` Route, /_authenticated/gta6, Gta6Page

- [ ] `src/routes/_authenticated/health.tsx` Route, /_authenticated/health, HealthOrigins, HEALTH_SECTION_TAB, HealthOverviewCards, HealthCompactHeader, HealthPage, health_entries, profiles, HealthSaveFeedback, HistoryNotice, Card, Input

- [ ] `src/routes/_authenticated/index.tsx` MarketplacePublishedAppViewer, MiraHandoff, Route, /_authenticated/, HOME_APP_GROUPS, HOME_ROUTE_GROUPS, HomeAppHub, HUB_APP_ICON_CLASS_NAME, HubAppIcon, HubGameAppIcon, HubAppIconContents, HubArtwork, MiraOverlayLauncher, Dashboard

- [ ] `src/routes/_authenticated/leaderboard.tsx` Route, /_authenticated/leaderboard, METRIC_LABEL, METRIC_UNIT, LeaderboardPage, friendships, public_profiles, Tab

- [ ] `src/routes/_authenticated/mira-agent.tsx` Route, /_authenticated/mira-agent, MiraAgentRoute

- [ ] `src/routes/_authenticated/mira-devices.tsx` Route, /_authenticated/mira-devices, MiraDevicesRoute

- [ ] `src/routes/_authenticated/postfach.tsx` Route, /_authenticated/postfach

- [ ] `src/routes/_authenticated/profile-page-impl.tsx` XpHistory, PROFILE_SETTINGS_COLS, PROFILE_TRAINING_COLS, NEEDS_PROFILE, ProfilePage, profiles, workouts, SettingsPageHeader, ProfileAvatar, ProfileSummaryCard, SettingsCategoryGroups, SettingsCategoryScreen, SettingsBlock, SettingsCategoryContent, SHORT_TUTORIALS, TUTORIAL_LOOKS, TutorialDirectory, Field, FeedbackPreview, CopyVersion, SettingProblem, ToggleRow

- [ ] `src/routes/_authenticated/profile.tsx` Route, /_authenticated/profile, ProfileSettingsHubRoute

- [ ] `src/routes/_authenticated/programs.tsx` Route, /_authenticated/programs, programs, program_days, user_programs, user_program_days, NO_PROGRAMS, ProgramsPage

- [ ] `src/routes/_authenticated/route.tsx` Route, /_authenticated, AuthenticatedLayout, CurrentAuthenticatedLayout

- [ ] `src/routes/_authenticated/run.tsx` Route, /_authenticated/run, RunDialog, RUN_LIMIT, NO_RUNS, runs, RunPage, profiles

- [ ] `src/routes/_authenticated/season.tsx` Route, /_authenticated/season, LEAGUES, NO_SEASON, seasons, shop_items, profiles, user_items, season_scores, SeasonHistory, SeasonPage

- [ ] `src/routes/_authenticated/settings.$category.tsx` Route, /_authenticated/settings/$category, ProfileSettingsCategoryRoute

- [ ] `src/routes/_authenticated/settings.apps.$appId.tsx` Route, /_authenticated/settings/apps/$appId, AppSettingsRoute

- [ ] `src/routes/_authenticated/shared.tsx` Route, /_authenticated/shared, SharedRoute

- [ ] `src/routes/_authenticated/tools.tsx` Studio, DARTS_TOOL, Route, /_authenticated/tools, AloToolsPage, Shelf, ToolButton

- [ ] `src/routes/_authenticated/training.tsx` Route, /_authenticated/training, TrainingPage

- [ ] `src/routes/_authenticated/workout.$exerciseId.tsx` Route, /_authenticated/workout/$exerciseId, MOTIVATIONAL, NOT_WAITING, MODE_LABEL, WorkoutScreen, exercises, profiles, workouts, Stat

- [ ] `src/routes/auth.tsx` AloFilm, TryAlo, Route, /auth, AuthPage, Field

- [ ] `src/routes/football.tsx` Route, /football, FootballPage, SportsLoading, SportsUnavailable, Matchdays

- [ ] `src/routes/marketplace.tsx` Route, /marketplace, MarketplacePage, MarketplaceGuestView, MarketplaceContent

- [ ] `src/routes/match.$matchId.tsx` Route, /match/$matchId, MatchPage, MatchMissing, MatchLoader, MatchDetails, Scoreboard, Events, MatchInfo

- [ ] `src/routes/sports.tsx` Route, /sports, DayBar, SportsPage

- [ ] `src/routes/u.$slug.tsx` Route, /u/$slug, Shell, PublicProfilePage, SeriesProgress, Stat

## Logik, Dienste und Hooks

- [ ] `src/apps/mira/mira-chat-title.ts` MAX_TITLE_CHARS, MAX_TITLE_WORDS, TITLE_STOP_WORDS, REQUEST_PREFIXES, APP_REQUEST

- [ ] `src/apps/mira/mira-copy.ts` 

- [ ] `src/apps/training/gym-calendar.ts` 

- [ ] `src/components/alo/background-parts.ts` WRITING, AloWorkspace, TutorialOverlay, HomeAppAccountSync

- [ ] `src/components/alo/island-icons.ts` ISLAND_ICONS

- [ ] `src/components/alo/useDeviceList.ts` 

- [ ] `src/components/alo-code/unsaved.ts` 

- [ ] `src/components/alo-code/use-code-model.ts` NONE

- [ ] `src/components/chat/types.ts` MESSAGE_COLUMNS, QUICK_EMOJIS

- [ ] `src/components/gta/gta6-sections.ts` GTA6_SECTIONS

- [ ] `src/components/gta/scene-phase.ts` SCENE_PHASES

- [ ] `src/components/marketplace/lazy-manifest-view.ts` MarketplaceManifestView

- [ ] `src/components/mira/mira-icons.ts` MIRA_ICONS

- [ ] `src/components/mira/mira-page-parts.ts` MiraAiSettingsScreen, MiraAppSettingsControls, MiraConnectorCatalog, MiraGallery, MiraLocal, MiraMarketplaceDraftsPanel, MiraPowerPanel, MiraRunwareTools, MIRA_PAGE_PARTS

- [ ] `src/components/mira/use-ask-mira.ts` 

- [ ] `src/components/profile/life-skills.ts` SKILL_ICONS

- [ ] `src/components/social/useChatPresence.ts` POLL_MS, TYPING_MS, NOBODY

- [ ] `src/components/social/useFriendActivityReady.ts` 

- [ ] `src/components/social/useSocialReady.ts` 

- [ ] `src/components/studio/studio-icons.ts` STUDIO_ICONS

- [ ] `src/components/tools/arcade-parts.ts` GAME_PARTS

- [ ] `src/components/tools/tool-icons.ts` TOOL_ICONS

- [ ] `src/components/tools/use-alo-list.ts` 

- [ ] `src/components/training/use-workout-removal.ts` workouts

- [ ] `src/components/ui/use-return-focus.ts` 

- [ ] `src/hooks/use-home-app-account-sync.ts` COLUMNS, UUID, home_app_sync_records, marketplace_apps, marketplace_app_versions

- [ ] `src/hooks/useAccountFootballFavorites.ts` CHANGE_EVENT

- [ ] `src/hooks/useAloAppLink.ts` 

- [ ] `src/hooks/useAutoGrowTextarea.ts` 

- [ ] `src/hooks/useAutoHideAppHeader.ts` APP_HEADER_IDLE_MS

- [ ] `src/hooks/useAutoHideModuleMenu.ts` MODULE_MENU_IDLE_MS

- [ ] `src/hooks/useAwake.ts` 

- [ ] `src/hooks/useCameraDetection.ts` DEPTH_GOOD, DEPTH_PARTIAL, UP_ANGLE, TEMPO_FAST, TEMPO_SLOW

- [ ] `src/hooks/useDisplayedPage.ts` 

- [ ] `src/hooks/useExerciseEngine.ts` 

- [ ] `src/hooks/useGlide.ts` 

- [ ] `src/hooks/useGoalMoment.ts` 

- [ ] `src/hooks/useHomeDayData.ts` NO_DAY, SHARED_READ_MS, health_entries, workouts

- [ ] `src/hooks/useLife.ts` 

- [ ] `src/hooks/useNexusUnread.ts` 

- [ ] `src/hooks/useNexusVideoPreview.ts` KEPT

- [ ] `src/hooks/useNotifications.ts` CHECK_INTERVAL_MS

- [ ] `src/hooks/usePetLife.ts` workouts

- [ ] `src/hooks/useReadiness.ts` health_entries, workouts

- [ ] `src/hooks/useRunRecorder.ts` NO_GPS, DENIED, KEEP_EVERY_MS

- [ ] `src/hooks/useSavedText.ts` 

- [ ] `src/hooks/useTurn.ts` 

- [ ] `src/hooks/useWorkoutRows.ts` workouts

- [ ] `src/integrations/lovable/index.ts` 

- [ ] `src/integrations/supabase/adminBackend.server.ts` 

- [ ] `src/integrations/supabase/auth-attacher.ts` 

- [ ] `src/integrations/supabase/auth-middleware.ts` SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY

- [ ] `src/integrations/supabase/authBackend.ts` ALO_AUTH_CONFIG

- [ ] `src/integrations/supabase/backendScope.ts` PROJECT_REF, SUPABASE_BACKEND_SCOPE

- [ ] `src/integrations/supabase/client.server.ts` 

- [ ] `src/integrations/supabase/client.ts` WebSocketImpl, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY

- [ ] `src/integrations/supabase/previewAuthStorage.ts` RESULT, PREVIEW_ZONES, UUID, EDITOR, TIMEOUT, RETRY_DELAY

- [ ] `src/integrations/supabase/publicBackendConfig.ts` RELEASE, ALO_PUBLIC_BACKEND

- [ ] `src/integrations/supabase/types.ts` Constants

- [ ] `src/lib/account-app-usage.ts` 

- [ ] `src/lib/account-data-export.ts` ACCOUNT_EXPORT_OWNERS, ACCOUNT_EXPORT_TABLES, PAGE, profiles

- [ ] `src/lib/account-device-lease.ts` 

- [ ] `src/lib/account-export-feedback.ts` 

- [ ] `src/lib/account-football-favorites.ts` ACCOUNT_FOOTBALL_FAVORITES

- [ ] `src/lib/account-preferences-sync.ts` alo_account_preferences

- [ ] `src/lib/account-preferences.ts` ACCOUNT_PREFERENCE_KEYS, DEFAULT_PROFILE_LOOK

- [ ] `src/lib/achievements.functions.ts` achievements, user_achievements

- [ ] `src/lib/admin-access-notice.ts` ADMIN_ACCESS_DENIED_NOTICE_KEY, ADMIN_ACCESS_DENIED_NOTICE

- [ ] `src/lib/admin-access-status.ts` 

- [ ] `src/lib/admin-apinex.functions.ts` alo_apinex_shared_key

- [ ] `src/lib/admin-leitstelle-policy.ts` AGENT_IDS

- [ ] `src/lib/admin-leitstelle.functions.ts` 

- [ ] `src/lib/admin-policy.ts` ADMIN_ROLE_MANAGER_USER_ID

- [ ] `src/lib/admin.functions.ts` 

- [ ] `src/lib/ai-context.ts` profiles, daily_stats, workouts, health_entries

- [ ] `src/lib/ai-plan.ts` EXERCISES

- [ ] `src/lib/ai-provider-errors.ts` 

- [ ] `src/lib/ai-provider-fetch.ts` 

- [ ] `src/lib/ai-provider-memory.ts` 

- [ ] `src/lib/ai-providers.ts` MODEL_FACTS, SUPPORTED_PROVIDER_CATALOG, DEFAULT_PROVIDERS, TASK_LABELS

- [ ] `src/lib/alarm-draft-feedback.ts` 

- [ ] `src/lib/alarm-sound.ts` ALARM_RAMP_SECONDS, ALARM_START_GAIN, ALARM_MAX_GAIN, AudioContextConstructor

- [ ] `src/lib/alarm.ts` ALARM_SETTINGS_EVENT, DEFAULT_ALARM_TIME, ALARM_GRACE_MS, DEFAULT_ALARM_SETTINGS, ALARM_WEEK, ALL_ALARM_DAYS, ALARM_DAY_SETS

- [ ] `src/lib/alo-alive.ts` TOUCHABLE, AREAS

- [ ] `src/lib/alo-app-sections.ts` TURNS

- [ ] `src/lib/alo-area-dock.ts` TABBED_AREAS, DOCK_PAGES

- [ ] `src/lib/alo-attachments.ts` ATTACHMENT_TEXT_PREVIEW_BYTES

- [ ] `src/lib/alo-auth-session.ts` 

- [ ] `src/lib/alo-calendar-day.ts` 

- [ ] `src/lib/alo-calendar.ts` ALO_CALENDAR_CHANGED, CALENDAR_CATEGORIES

- [ ] `src/lib/alo-code/agent.ts` MAX_READ_LINES, TOOLS

- [ ] `src/lib/alo-code/github.ts` API, MAX_FILE_BYTES, MAX_LOG, MAX_FAILED_LOGS, GitHubStatusError, GitHubRepository

- [ ] `src/lib/alo-code/handoff.ts` 

- [ ] `src/lib/alo-code/line-diff.ts` MAX_CELLS

- [ ] `src/lib/alo-code/loop.ts` MAX_TOOL_OUTPUT, MAX_CONVERSATION, KEEP_RECENT, DROPPED

- [ ] `src/lib/alo-code/models.ts` FAMILIES, SMALL_OR_OTHER, NO_CONVERSATION

- [ ] `src/lib/alo-code/omniroute.ts` FREE_CODE_MODEL, FREE_CODE_MODELS, MAX_OUTPUT_TOKENS, SMALL_OUTPUT_TOKENS, ANSWER_TIMEOUT_MS, BUSY, MAX_TRIES, MAX_WAIT_MS, LOCAL_HOSTS, OmniRouteError

- [ ] `src/lib/alo-code/session.ts` STEP_LIMITS, DEFAULT_MODEL, EMPTY, AloCodeSession

- [ ] `src/lib/alo-code/skills.ts` SKILL_GROUPS, MAX_PINNED_SKILLS, CODE_SKILLS

- [ ] `src/lib/alo-code/turns.ts` KINDS, CODE_STAGES

- [ ] `src/lib/alo-code/workspace.ts` SECRET_FILE, EXAMPLE_FILE, SECRET_FOLDER, MAX_CONTENT, MAX_CHANGED_FILES, MAX_SEARCHED_FILES, MAX_FOUND_LINES, PARALLEL_READS, NOT_TEXT, Workspace

- [ ] `src/lib/alo-code-repository-preference.ts` 

- [ ] `src/lib/alo-connect-round.ts` 

- [ ] `src/lib/alo-connect.ts` 

- [ ] `src/lib/alo-day.ts` 

- [ ] `src/lib/alo-dock-active.ts` 

- [ ] `src/lib/alo-dock-folders.ts` ALO_DOCK_FOLDERS_KEY, ALO_FOLDER_LIMIT, ALO_FOLDER_NAME_LIMIT, ALO_DOCK_DEFAULT_VERSION

- [ ] `src/lib/alo-dock-profiles.ts` 

- [ ] `src/lib/alo-dock.ts` ALO_DOCK_KEY, ALO_DOCK_LIMIT, ALO_DOCK_DEFAULTS

- [ ] `src/lib/alo-effects.ts` SLOW_SCROLL_KEY, WEAK_DEVICE_LIMIT, FRAMES_PER_SAMPLE, SLOW_FRAME_MS, SLOW_SAMPLES

- [ ] `src/lib/alo-film.ts` ALO_FILM_EVENT, FILM_SEEN_KEY, ALO_FILM

- [ ] `src/lib/alo-journal.ts` 

- [ ] `src/lib/alo-knowledge-links.ts` MAX_KNOWLEDGE_LINKS

- [ ] `src/lib/alo-launcher-shortcuts.ts` ALO_LAUNCHER_SHORTCUT_COOKIE, ALO_LAUNCHER_SHORTCUT_LIMIT, ALO_LAUNCHER_SHORTCUTS, DEFAULT_ALO_LAUNCHER_SHORTCUTS

- [ ] `src/lib/alo-library-search.ts` ALO_LIBRARY_QUERY_LIMIT

- [ ] `src/lib/alo-lists.ts` ALO_LISTS_EVENT, MAX_ROWS, CHECKS

- [ ] `src/lib/alo-markdown-export.ts` 

- [ ] `src/lib/alo-milestones.ts` 

- [ ] `src/lib/alo-motion.ts` 

- [ ] `src/lib/alo-note-list.ts` MAX_NOTE_TAGS, MAX_NOTE_TAG_LENGTH

- [ ] `src/lib/alo-notification-center.ts` ALO_NOTIFICATION_FILTERS

- [ ] `src/lib/alo-page-sidebar-navigation.ts` 

- [ ] `src/lib/alo-page-transition.ts` ALO_PAGE_TRANSITION

- [ ] `src/lib/alo-permissions.ts` ALO_SENSITIVE_ACTION_PATTERNS

- [ ] `src/lib/alo-personal-challenges.ts` PERSONAL_CHALLENGES_CHANGED, LIMIT

- [ ] `src/lib/alo-personal-tools.ts` FINANCE_CATEGORIES

- [ ] `src/lib/alo-personal-training.ts` TRAINING_MUSCLES, STANDARD_TRAINING_MOVES

- [ ] `src/lib/alo-preferences.ts` DEFAULT_A11Y_PREFS, TEXT_SCALE_LABELS, MOTION_LABELS, CONTRAST_LABELS, EFFECTS_LABELS, TRACKED_APPS, APP_LABELS, PATH_PREFIXES

- [ ] `src/lib/alo-private-tournament.ts` PRIVATE_TOURNAMENT_CHANGED

- [ ] `src/lib/alo-remote.ts` REMOTE_DEVICE_ID_KEY, REMOTE_DEVICE_LABEL_KEY, REMOTE_COMMAND_OPEN, REMOTE_COMMAND_HELLO, REMOTE_COMMAND_POLL_MS, ALO_REMOTE_ROUTES, REMOTE_LABEL_MAX

- [ ] `src/lib/alo-routines.ts` ROUTINE_APPS, MAX_ROUTINES, MAX_ROUTINE_STEPS, MAX_RUNS

- [ ] `src/lib/alo-search-favorites.ts` MAX_SEARCH_FAVORITES

- [ ] `src/lib/alo-search-ranking.ts` 

- [ ] `src/lib/alo-security-summary.ts` 

- [ ] `src/lib/alo-share-copy.ts` 

- [ ] `src/lib/alo-shortcut-edit.ts` SHORTCUT_TARGETS

- [ ] `src/lib/alo-start-page.ts` 

- [ ] `src/lib/alo-store.ts` ALO_EVENT, ALO_REMOTE_EVENT

- [ ] `src/lib/alo-sync-engine.ts` LOCAL, RECORD_KINDS

- [ ] `src/lib/alo-sync.ts` SYNC_EVENT, alo_records

- [ ] `src/lib/alo-task-checklist.ts` MAX_TASK_STEPS, MAX_TASK_STEP_TITLE

- [ ] `src/lib/alo-task-completion.ts` 

- [ ] `src/lib/alo-task-conflict.ts` 

- [ ] `src/lib/alo-task-dependency.ts` 

- [ ] `src/lib/alo-task-estimate.ts` MAX_TASK_ESTIMATE_MINUTES

- [ ] `src/lib/alo-task-groups.ts` TASK_GROUPS, ORDER

- [ ] `src/lib/alo-task-link.ts` 

- [ ] `src/lib/alo-task-priority.ts` 

- [ ] `src/lib/alo-task-reminder.ts` 

- [ ] `src/lib/alo-task-summary.ts` 

- [ ] `src/lib/alo-task-wait.ts` 

- [ ] `src/lib/alo-today-overview.ts` 

- [ ] `src/lib/alo-tools.ts` ALO_TOOLS, OPEN_ALO_TOOL

- [ ] `src/lib/alo-ui.ts` PAGES

- [ ] `src/lib/alo-version.ts` ALO_VERSION, ALO_VERSION_DATE, VERSION_PATTERN, DATE_PATTERN

- [ ] `src/lib/app-registry.ts` ALO_APP_REGISTRY

- [ ] `src/lib/app-settings.ts` APP_SETTINGS_ENTRIES

- [ ] `src/lib/arcade.ts` ARCADE_GAMES, DUEL_ROUNDS, DUEL_NAMES, KNOWLEDGE, MARK

- [ ] `src/lib/battle-clock.functions.ts` 

- [ ] `src/lib/battle-clock.ts` STEP_MS

- [ ] `src/lib/battle-invitation-client.ts` UUID_PATTERN, INVITATION_STATUSES, MODES, GATE_CLOSED, friendships, battles

- [ ] `src/lib/battle-invitation-gate.ts` BATTLE_INVITATIONS_UI_ENABLED

- [ ] `src/lib/battle-invitations-runtime.ts` 

- [ ] `src/lib/battle-invite-preview.ts` 

- [ ] `src/lib/battle-result.ts` OUTCOME_LABEL

- [ ] `src/lib/battle-view.ts` NAMES

- [ ] `src/lib/battle.functions.ts` JOIN_RATE_WINDOW_MS, JOIN_RATE_MAX, BATTLE_MODES, battles

- [ ] `src/lib/body-metrics.ts` HEIGHT_KEY

- [ ] `src/lib/body-model.ts` PARTS, ALL, BEST_VIEW

- [ ] `src/lib/boss.ts` BOSSES, MAX_FRIENDS, MAX_DAMAGE, TEAM, HIT

- [ ] `src/lib/breathing-coach.ts` BREATHING_PATTERNS

- [ ] `src/lib/browser-agent.functions.ts` 

- [ ] `src/lib/browser-agent.server.ts` MAX_BYTES, MAX_TEXT_CHARS, MAX_LINKS, FETCH_TIMEOUT_MS, TRUSTED_PUBLIC_HOSTS

- [ ] `src/lib/browser-answer.ts` 

- [ ] `src/lib/browser-bar.ts` EMPTY

- [ ] `src/lib/browser-extras.ts` MAX_BROWSER_ITEMS, MAX_BROWSER_TITLE, MAX_BROWSER_START_URL, MAX_BROWSER_ITEM_URL, MAX_BROWSER_VISITS, MAX_BROWSER_TABS, MAX_BROWSER_PLACE

- [ ] `src/lib/browser-fetch.ts` BROWSER_FETCH_TIMEOUT_MS, BROWSER_CACHE_TTL_MS, MAX_BROWSER_CACHE_ENTRIES, MAX_BROWSER_CACHE_CHARS

- [ ] `src/lib/browser-frame-messages.ts` 

- [ ] `src/lib/browser-link-privacy.ts` 

- [ ] `src/lib/browser-omnibox.ts` MAX_BROWSER_SUGGESTIONS, SEARCH_ENGINE

- [ ] `src/lib/browser-page-loading.ts` 

- [ ] `src/lib/cached-read.ts` HOME_DATA_CACHE_TTL_MS

- [ ] `src/lib/calendar-view.ts` 

- [ ] `src/lib/cali-clock.ts` READY_SECONDS, REST_STEP, REST_MIN, REST_MAX

- [ ] `src/lib/cali-coach-safety.ts` 

- [ ] `src/lib/cali-coach.functions.ts` MODEL, coach_advice

- [ ] `src/lib/cali-session.ts` KEEP_MS

- [ ] `src/lib/calisthenics.ts` CALI_PATHS, CHECKIN_KEY

- [ ] `src/lib/call-start.functions.ts` 

- [ ] `src/lib/calls/audio-packet-check.ts` 

- [ ] `src/lib/calls/call-notifications.ts` CALL_NOTIFICATION_KIND, CALL_NOTIFICATION_ACTION

- [ ] `src/lib/calls/call-push.ts` 

- [ ] `src/lib/calls/call-session.ts` CallSession

- [ ] `src/lib/calls/calls-client.ts` START_CALL_MESSAGES, SIGNAL_TYPES

- [ ] `src/lib/calls/ice-diagnostic.ts` 

- [ ] `src/lib/calls/ice.ts` DEFAULT_STUN_URLS

- [ ] `src/lib/calls/minimized-audio-call.ts` 

- [ ] `src/lib/calls/remote-playback.ts` 

- [ ] `src/lib/calls/ringtone.ts` Ctor

- [ ] `src/lib/calls/supabase-calls.ts` call_signals, calls

- [ ] `src/lib/calls/turn-browser.ts` 

- [ ] `src/lib/calls/turn-credentials.functions.ts` calls

- [ ] `src/lib/calls/turn-credentials.server.ts` TTL_SECONDS, TURN_URI

- [ ] `src/lib/calls/turnix-turn.server.ts` 

- [ ] `src/lib/capsule.ts` CAPSULE_TIMES

- [ ] `src/lib/chat-backend.ts` MESSAGE_COLUMNS, rooms, messages, message_reactions

- [ ] `src/lib/chat-extras.ts` PREFS_KEY, DRAFTS_KEY, QUICK_REPLIES

- [ ] `src/lib/chess-match.ts` MOVE, MAX_MOVES, NOW_MS

- [ ] `src/lib/chess-photo-analysis.ts` START_PLACEMENT, EMPTY_PLACEMENT

- [ ] `src/lib/chess-practice.ts` PRACTICE_PUZZLES

- [ ] `src/lib/click-sound.ts` Audio

- [ ] `src/lib/cloud-data-export.ts` CLOUD_EXPORT_FORMAT, CLOUD_EXPORT_SPECS

- [ ] `src/lib/club-account-scope.ts` 

- [ ] `src/lib/club-feed-preview.ts` 

- [ ] `src/lib/club-planning.ts` CLUB_PLAN_PREFIX, CLUB_PLAN_LOAD_LIMIT

- [ ] `src/lib/club.functions.ts` JOIN_RATE_WINDOW_MS, JOIN_RATE_MAX, clubs, club_members

- [ ] `src/lib/coach-chat.functions.ts` MODEL, MAX_TOOL_ROUNDS, TOOLS, profiles, daily_stats, runs, health_entries, workouts

- [ ] `src/lib/coach-log.ts` COACH_EXERCISES, COACH_EXERCISE_IDS

- [ ] `src/lib/coach-plan.functions.ts` MODEL, training_plans, plan_days, profiles, daily_stats

- [ ] `src/lib/coach-plan.server.ts` FOCUS_CYCLE, FOCUS_EXERCISE

- [ ] `src/lib/coach-safety.ts` 

- [ ] `src/lib/coach.functions.ts` MODEL, RATE_LIMIT_MS, coach_advice, profiles, daily_stats

- [ ] `src/lib/conversation-layout.ts` 

- [ ] `src/lib/countdown.ts` 

- [ ] `src/lib/daily-goal.ts` DAILY_GOAL_MIN, DAILY_GOAL_MAX, DAILY_GOAL_STEP, workouts, profiles

- [ ] `src/lib/darts-board.ts` DARTS_SECTOR_ORDER, INNER_BULL_RADIUS, OUTER_BULL_RADIUS, TRIPLE_INNER_RADIUS, TRIPLE_OUTER_RADIUS, DOUBLE_INNER_RADIUS, BOARD_VIEWBOX_SIZE, BOARD_VIEWBOX_CENTER, BOARD_PLAY_RADIUS

- [ ] `src/lib/darts-distance.ts` 

- [ ] `src/lib/darts-duel.functions.ts` 

- [ ] `src/lib/darts-duel.ts` 

- [ ] `src/lib/darts-match.ts` DARTS_START_SCORE, DARTS_DEFAULT_AI_SKILL, MIN_AI_SKILL, MAX_AI_SKILL

- [ ] `src/lib/darts-thrower.ts` DARTS_THROWER_STANCE_STEP, MIN_STANCE, MAX_STANCE, MAX_OFFSET_PX, MAX_ARM_ROTATION_DEGREES

- [ ] `src/lib/darts-xp.functions.ts` 

- [ ] `src/lib/dashboard-accessibility.ts` 

- [ ] `src/lib/dashboard-account-snapshot.ts` 

- [ ] `src/lib/dashboard-layout.ts` WIDGET_CATALOG, DEFAULT_LAYOUT, STORAGE_KEY_PREFIX, DASHBOARD_ACCOUNT_LOCAL_CHANGE, DASHBOARD_ACCOUNT_RESTORED, LAYOUT_FILE_TYPE

- [ ] `src/lib/dashboard-workspace-tasks.ts` 

- [ ] `src/lib/day-line.ts` KIND

- [ ] `src/lib/design-style.ts` DESIGN_STYLES, DEFAULT_DESIGN_STYLE, STORAGE_KEY

- [ ] `src/lib/device-actions.ts` DEVICE_TOOLS, DEVICE_LEVELS, ANDROID_CAPABILITIES, DEVICE_APPS, DEVICE_SETTINGS, DEVICE_KEYS, DEVICE_FOLDERS, REASONS

- [ ] `src/lib/dock-account-snapshot.ts` DOCK_ACCOUNT_APP_IDS, APP_IDS, DOCK_ACCOUNT_LOCAL_CHANGE, DOCK_ACCOUNT_RESTORED

- [ ] `src/lib/dynamic-import-recovery.ts` RETRY_KEY

- [ ] `src/lib/error-capture.ts` TTL_MS

- [ ] `src/lib/error-page.ts` 

- [ ] `src/lib/error-report-dedup.ts` 

- [ ] `src/lib/error-report-payload.ts` ERROR_REPORT_CATEGORIES, ERROR_REPORT_SEVERITIES, ERROR_REPORT_SOURCES, ERROR_REPORT_ROUTE_KEYS, REPORT_KEYS

- [ ] `src/lib/error-report-summary.ts` AREAS

- [ ] `src/lib/error-report-view.ts` 

- [ ] `src/lib/error-reporting.functions.ts` 

- [ ] `src/lib/error-reporting.server.ts` WEBHOOK_ENV_NAME, WEBHOOK_HOST, WEBHOOK_PATH, REQUEST_TIMEOUT_MS, MAX_REPORTS_PER_WINDOW, REPORT_WINDOW_MS

- [ ] `src/lib/error-reports.ts` STORAGE_KEY, MAX_REPORTS

- [ ] `src/lib/exercise-catalog.ts` 

- [ ] `src/lib/exercise-library.ts` 

- [ ] `src/lib/exercise-tone.ts` TURNS

- [ ] `src/lib/exercises.ts` EXERCISE_CONFIG

- [ ] `src/lib/extra-features.ts` WATER_KEY, MOOD_KEY, FAV_KEY, NOTES_KEY, STEPS_GOAL_KEY, SEEN_PR_KEY, WATER_GOAL_ML, MOOD_LABELS, MOOD_EMOJI, MAX_WORKOUT_NOTE_LENGTH

- [ ] `src/lib/extras-stores.ts` MAX_WATCHLIST, MAX_IDS, MAX_COUNT, GAME_LABELS

- [ ] `src/lib/failure-text.ts` OFFLINE, UNREACHABLE, SIGNED_OUT, ServerUnreachable

- [ ] `src/lib/favorite-teams.ts` FAVORITE_TEAMS_STORAGE_KEY, MAX_FAVORITE_TEAMS

- [ ] `src/lib/feature-intros.ts` PAGE_INTROS, TOOL_SCENES, INTRO_PAGES

- [ ] `src/lib/feature-release-digest.ts` FEATURE_RELEASE_KEY_PATTERN, FEATURE_RELEASE_TITLE_MAX, FEATURE_RELEASE_BODY_MAX, CONTROL_CHARACTERS, BIDI_CONTROLS, UNSAFE_MARKUP_OR_URL

- [ ] `src/lib/feedback.ts` SOUND_KEY, HAPTICS_KEY, Ctor

- [ ] `src/lib/focus-mode.ts` FOCUS_MINUTES, FOCUS_DURATIONS, FOCUS_APPS, DEFAULT_FOCUS_OPTIONS

- [ ] `src/lib/food-log.ts` FOOD_LOG_KEY, FOOD_LOG_EVENT, DAYS_KEPT, ENTRIES_PER_DAY

- [ ] `src/lib/food-shape.ts` MEALS

- [ ] `src/lib/foods.ts` TABLE, FOODS, NAMES, NUMBERS, WEIGHTS, FILLERS

- [ ] `src/lib/football-favorites.ts` FOOTBALL_FAVORITES_STORAGE_KEY, FOOTBALL_FAVORITES_LIMIT

- [ ] `src/lib/football-match-statistics.ts` 

- [ ] `src/lib/football.ts` FOOTBALL_FETCH_TIMEOUT_MS, FOOTBALL_OPENLIGADB_COMPETITIONS, OPENLIGADB_BASE, SPORTSDB_BASE, NATIONAL_TEAM_ID, FOOTBALL_LEAGUES, FINISHED_STATUSES, LIVE_STATUSES

- [ ] `src/lib/format-number.ts` 

- [ ] `src/lib/frequent-pages.ts` APP_PAGES, PAGE_LIMIT, MIN_OPENS

- [ ] `src/lib/friend-activity-consent.ts` 

- [ ] `src/lib/friend-app-shares.supabase.ts` friend_app_shares

- [ ] `src/lib/friend-app-shares.ts` FRIEND_APP_SHARES_MAX

- [ ] `src/lib/friend-code.ts` 

- [ ] `src/lib/friend-message.ts` profiles

- [ ] `src/lib/friends/friend-code.ts` FRIEND_CODE_ALPHABET, FRIEND_CODE_LENGTH, FRIEND_CODE_PATTERN, FRIEND_CODE_PROBLEM_TEXT

- [ ] `src/lib/friends/friends-client.ts` KNOWN_STATUSES

- [ ] `src/lib/friends/postfach.ts` KINDS, POSTFACH_PAGE_SIZE

- [ ] `src/lib/friends/rpc.ts` BackendNotReadyError, RegisteredAccountRequiredError, FriendFeatureError, UUID_PATTERN

- [ ] `src/lib/friends/supabase-friends.ts` postfach_items, friendships, public_profiles

- [ ] `src/lib/game-account-controls.ts` GAME_CONTROL_KEYS

- [ ] `src/lib/game-account-favorites.ts` 

- [ ] `src/lib/game-challenges.ts` MAX_GAME_CHALLENGES, MAX_CHALLENGE_ROUNDS, DAY

- [ ] `src/lib/game-cloud-owner.ts` 

- [ ] `src/lib/game-fullscreen.ts` 

- [ ] `src/lib/game-menu-preferences.ts` DEFAULT_GAME_MENU_PREFERENCES

- [ ] `src/lib/games-catalog.ts` GAME_INPUT_OPTIONS, ALO_GAMES

- [ ] `src/lib/gemini-access.server.ts` 

- [ ] `src/lib/gemini-models.ts` GEMINI_MODEL_LABELS, FAST_GEMINI_TASKS

- [ ] `src/lib/gemini.server.ts` MAX_OUTPUT_TOKENS, MAX_AUTHORING_OUTPUT_TOKENS, DEEP_REASONING_TASKS

- [ ] `src/lib/ghost.ts` MAX_MARKS, MAX_TIME

- [ ] `src/lib/grow-fields.ts` 

- [ ] `src/lib/gta6-assistant.ts` 

- [ ] `src/lib/gta6-catalog.ts` GTA6_VEHICLE_CLASSES, GTA6_GAME_FACTS

- [ ] `src/lib/gta6-checklists.ts` 

- [ ] `src/lib/gta6-completion.ts` GTA6_GOAL_GROUPS, GTA6_GOALS, GTA6_GOAL_COUNT, GTA6_GUIDE_SOURCES

- [ ] `src/lib/gta6-garage-filter.ts` 

- [ ] `src/lib/gta6-garage-media.ts` GARAGE_IMAGE_TYPES, GARAGE_PHOTO_LIMIT, DB, STORE

- [ ] `src/lib/gta6-garage-poster.ts` PALETTES

- [ ] `src/lib/gta6-guide.ts` 

- [ ] `src/lib/gta6-import.ts` GTA6_IMPORT_LIMIT

- [ ] `src/lib/gta6-places.ts` GTA6_REGIONS

- [ ] `src/lib/gta6-progress.ts` GTA6_PROGRESS_STORAGE_KEY, GTA6_BACKUP_STORAGE_KEY, GTA6_DEFAULT_HOME_STORAGE_KEY, GTA6_VEHICLE_HISTORY_KINDS, GTA6_TUNING_AREAS, GTA6_COLLECTIBLE_CATEGORIES, GTA6_MARKER_CATEGORIES, RETIRED_STARTERS

- [ ] `src/lib/gta6-story.ts` GTA6_CHAPTERS, GTA6_STORY, GTA6_NO_RETURN, GTA6_MISSABLES, GTA6_STORY_TOTAL

- [ ] `src/lib/gta6-trophies.ts` GTA6_TROPHIES, GTA6_TROPHY_GRADES

- [ ] `src/lib/gta6-vehicles.ts` GTA6_VEHICLE_GROUPS, GTA6_VEHICLE_MODELS

- [ ] `src/lib/gym-partner.ts` 

- [ ] `src/lib/habits.ts` HABIT_WEEKDAYS, EVERY_HABIT_DAY, MAX_HABITS, MAX_HABIT_NAME

- [ ] `src/lib/health-connect.ts` STORAGE_LAST, STORAGE_AUTO, STORAGE_CACHE, HC_PLAY_STORE, HC_PACKAGE, health_entries, profiles

- [ ] `src/lib/health-days.ts` HEALTH_MEASURES

- [ ] `src/lib/health-entry.ts` HealthEntryInputError

- [ ] `src/lib/health-export.ts` CSV_HEADER

- [ ] `src/lib/health-glance.ts` 

- [ ] `src/lib/health-milestones.ts` 

- [ ] `src/lib/health-origin.ts` HEALTH_VALUES

- [ ] `src/lib/home-app-account-sync.ts` HOME_APP_SYNC_APPLIED, HOME_APP_SYNC_REQUEST, HOME_APP_SYNC_MAX_RECORDS, HOME_APP_SYNC_BUILTIN_IDS, BUILTIN_IDS, UUID, MAX_BYTES

- [ ] `src/lib/home-app-hub.ts` HOME_BACKGROUND_PRESETS, HOME_APP_TILE_SIZES, HOME_APP_TILE_SIZE_CLASS_NAMES, HOME_APP_TILE_SIZE_LABELS, HOME_WIDGET_SIZES, HOME_WIDGET_SIZE_CLASS_NAMES, HOME_WIDGET_SIZE_LABELS, HOME_DEFAULT_BACKGROUND, EMPTY_HOME_APP_HUB_SETTINGS, HOME_BACKGROUND_MAX_UPLOAD_BYTES, HOME_BACKGROUND_MAX_PIXELS, HOME_BACKGROUND_MAX_SOURCE_DIMENSION, HOME_BACKGROUND_MAX_OUTPUT_DIMENSION, HOME_BACKGROUND_MAX_OUTPUT_BYTES, HOME_APP_DRAG_THRESHOLD_PX, HOME_PRESET_IDS, HOME_IMAGE_TYPES, HOME_APP_ID_PATTERN, HOME_MARKETPLACE_APP_ID_PATTERN, HOME_NAME_MAX_CHARS, HOME_MAX_APP_IDS, HOME_MAX_NAME_OVERRIDES, HOME_MAX_FAVORITES, HOME_MAX_COLLAPSED_GROUPS, HOME_MAX_SETTINGS_BYTES, HOME_MAX_WIDGETS, HOME_APP_TILE_SIZE_SET, HOME_WIDGET_ID_SET, HOME_WIDGET_SIZE_SET, HOME_BACKGROUND_DB_NAME, HOME_BACKGROUND_DB_VERSION, HOME_BACKGROUND_OBJECT_STORE

- [ ] `src/lib/home-app-launcher.ts` 

- [ ] `src/lib/home-app-menus.ts` HOME_OTHER_AREAS, ALO_WORKSPACE_TOOLS, ALO_WORKSPACE_MENU_ORDER

- [ ] `src/lib/home-app-sync-status.ts` 

- [ ] `src/lib/home-dashboard-date.ts` MILLISECONDS_PER_DAY

- [ ] `src/lib/home-day-widgets.ts` NEXUS_UNREAD_SUMMARY_THRESHOLD

- [ ] `src/lib/home-profile.ts` EMPTY_HOME_PROFILE, COLUMNS, profiles

- [ ] `src/lib/home-recent-apps.ts` HOME_RECENT_APPS_MAX, MAX_STORED_BYTES, HOME_RECENT_APPS_EVENT, MAX_RECENT_OPENS, MAX_AGE_MS

- [ ] `src/lib/home-spaces.ts` HOME_SPACE_TEMPLATES

- [ ] `src/lib/home-widget-pages.ts` HOME_WIDGET_DEFAULT_PAGE, HOME_WIDGET_PAGES_EVENT

- [ ] `src/lib/home-widget-registry.ts` HOME_WIDGET_CATALOG

- [ ] `src/lib/home-widget-view-models.ts` 

- [ ] `src/lib/island-events.ts` CONTROL_CENTER

- [ ] `src/lib/island.ts` 

- [ ] `src/lib/kupferkern-progress.ts` KUPFERKERN_LEVELS

- [ ] `src/lib/leitstelle-chat-adapter.server.ts` 

- [ ] `src/lib/leitstelle-chat-cloud.server.ts` 

- [ ] `src/lib/leitstelle-chat-confirmation.ts` 

- [ ] `src/lib/leitstelle-chat-core.ts` 

- [ ] `src/lib/leitstelle-chat-dates.ts` 

- [ ] `src/lib/leitstelle-chat-reference.ts` 

- [ ] `src/lib/leitstelle-chat-search.ts` 

- [ ] `src/lib/leitstelle-chat-threads.ts` 

- [ ] `src/lib/leitstelle-chat-transport.server.ts` 

- [ ] `src/lib/leitstelle-chat.functions.ts` 

- [ ] `src/lib/leitstelle-plan-theme.ts` 

- [ ] `src/lib/level.ts` MAX_LEVEL, XP_PER_REP, XP_PER_PLANK_SEC, TITLES

- [ ] `src/lib/life-facts.ts` workouts, profiles

- [ ] `src/lib/life-look.ts` 

- [ ] `src/lib/life-refresh.ts` 

- [ ] `src/lib/life-rpg.ts` SKILLS, SKILL_IDS, SOURCES, LIFE_FACT_KEYS, MAX_SKILL, PATHS, FRAME_AT, BADGES

- [ ] `src/lib/link-embeds.ts` TIKTOK_HOSTS, SHORT_HOSTS, URL_RE, TRAILING_PUNCT_RE, VALID_ID

- [ ] `src/lib/local-block-app.ts` 

- [ ] `src/lib/local-chat.ts` LEGACY_SYSTEM_WELCOME, CURRENT_SYSTEM_WELCOME

- [ ] `src/lib/local-store.ts` PREFIX, PRIVATE_HEALTH_PREFIX, PRIVATE_BROWSER_PREFIX, BROWSER_KEY, USAGE_KEY, FOCUS_KEY, PRIVATE_FOCUS_PREFIX, PRIVATE_USAGE_PREFIX, HEALTH_KEYS

- [ ] `src/lib/lovable-error-reporting.ts` 

- [ ] `src/lib/marketplace-authoring.ts` MARKETPLACE_LEGACY_MANIFEST_SCHEMA_VERSION, MARKETPLACE_MANIFEST_SCHEMA_VERSION, MARKETPLACE_FLEX_MANIFEST_SCHEMA_VERSION, MARKETPLACE_PERSONAL_DATA_MANIFEST_SCHEMA_VERSION, MARKETPLACE_MAX_MANIFEST_BYTES, MARKETPLACE_MAX_BLOCKS, MARKETPLACE_MAX_ENTRY_LOG_FIELDS, MARKETPLACE_MAX_ENTRY_LOG_ENTRIES, MARKETPLACE_MAX_ACTIONS, MARKETPLACE_MIN_QUIZ_QUESTIONS, MARKETPLACE_MAX_QUIZ_QUESTIONS, MARKETPLACE_MAX_QUIZ_CHOICES, MARKETPLACE_MAX_PUBLISHED_APPS, MARKETPLACE_MAX_LOCAL_INSTALLS, MARKETPLACE_MAX_LOCAL_STATE_BYTES, MARKETPLACE_MAX_GOAL_CHARS, MARKETPLACE_GAME_THEMES, MARKETPLACE_ICON_IDS, MARKETPLACE_ICON_SET, UUID_PATTERN, UNSAFE_TEXT_PATTERN, EMPTY_MARKETPLACE_PUBLISHED_INSTALL_STATE

- [ ] `src/lib/marketplace-availability.ts` PLATFORM_APP_ROUTES

- [ ] `src/lib/marketplace-calculator.ts` 

- [ ] `src/lib/marketplace-chat-intent.ts` APP_WORD, COMPOUND_APP_REQUEST, APP_COMPARISON_REQUEST, APP_DESCRIPTION, GAME_WORD, DIRECT_CUSTOM_PRODUCT, CREATE_REQUEST, EDIT_REQUEST, NEGATED_EDIT_COMMAND_PREFIX, NEGATED_EDIT_COMMAND_SUFFIX, ENGLISH_NEGATED_EDIT_REQUEST, DIRECT_DRAFT_EDIT, DRAFT_OBJECT, EXPLICITLY_NEW, WANTS_APP, NEGATED_APP_REQUEST, APP_LIKE_PRODUCT, PERSONAL_VALUE_RECORD_TARGET, PERSONAL_VALUE_RECORD_ACTION, NEGATED_PERSONAL_VALUE_RECORD, ENGLISH_PERSONAL_VALUE_RECORD_ACTION, ENGLISH_NEGATED_PERSONAL_VALUE_RECORD, ENGLISH_LIST_OR_ADVICE_REQUEST, EXPLICIT_TOOL_PURPOSE, NEGATED_TOOL_REQUEST, NEGATED_TOOL_PURPOSE, NEGATED_APP_LIKE_REQUEST, ENGLISH_NEGATED_APP_LIKE_REQUEST, ENGLISH_NEGATED_APP_CREATION_REQUEST, APP_LIKE_INTENT_CLAUSE_BREAK, PERSONAL_VALUE_RECORD_INTENT_CLAUSE_BREAK, POSITIVE_APP_LIKE_ALTERNATIVE, NON_PRODUCT_APP_LIKE_ALTERNATIVE, FIRST_PERSON_APP_CAPABILITY_QUESTION, APP_CAPABILITY_QUESTION, ENGLISH_APP_CAPABILITY_QUESTION, INDIRECT_APP_CAPABILITY_QUESTION, APP_LIKE_TARGET_NOUN, DETERMINED_APP_TARGET, FIRST_PERSON_APP_LIKE_PRODUCT_WISH, ENGLISH_DIRECT_APP_LIKE_PRODUCT_WISH, GERMAN_DIRECT_APP_TARGET_NOUN, GERMAN_DIRECT_DETERMINED_APP_TARGET, GERMAN_DIRECT_APP_LIKE_PRODUCT_WISH, ENGLISH_DIRECT_APP_CREATION_QUESTION, PERSONAL_APP_TARGET, INFORMATION_QUESTION, ENGLISH_INFORMATION_QUESTION, INDIRECT_INFORMATION_REQUEST, ENGLISH_INDIRECT_INFORMATION_REQUEST, ENGLISH_WANT_TO_KNOW_INFORMATION_REQUEST, APP_OVERVIEW_REQUEST, PLAIN_LIST_RESULT_REQUEST, APP_SEQUENCE_WORDS, COORDINATED_APP_TARGET_AFTER_LIST, COORDINATED_LIST_RESULT_AFTER_LIST, PLAIN_LIST_FOLLOWUP_REQUEST, APP_CREATION_LEAD, INTERACTIVE_SHOPPING_LIST_REQUEST, NEGATED_SHOPPING_LIST_REQUEST, CHECKLIST_PRODUCT, INTERACTIVE_CHECKLIST_REQUEST, CHECKLIST_INTENT_CLAUSE_BREAK, NEGATED_CHECKLIST_REQUEST, NEGATED_INTERACTIVE_CHECKLIST_REQUEST

- [ ] `src/lib/marketplace-collections.ts` MARKETPLACE_COLLECTIONS, RECOMMENDED_MARKETPLACE_IDS, NEW_MARKETPLACE_IDS

- [ ] `src/lib/marketplace-connect-game.ts` 

- [ ] `src/lib/marketplace-draft-quality.ts` 

- [ ] `src/lib/marketplace-interests.ts` MARKETPLACE_INTERESTS

- [ ] `src/lib/marketplace-manifest-tidy.ts` NOTES, FIELD_NOTES, GAME_BLOCKS, USEFUL_BLOCKS, THEMES

- [ ] `src/lib/marketplace-maze.ts` 

- [ ] `src/lib/marketplace-runtime.ts` 

- [ ] `src/lib/marketplace-search.ts` 

- [ ] `src/lib/marketplace-taglines.ts` TAGLINES

- [ ] `src/lib/marketplace-version-history.ts` MAX_HISTORY, MAX_BYTES

- [ ] `src/lib/marketplace.functions.ts` 

- [ ] `src/lib/marketplace.ts` MARKETPLACE_APP_ROUTES, BUNDLED_MARKETPLACE_CATALOG, MARKETPLACE_CATALOG, MARKETPLACE_AUTHOR_ACTIONS, MARKETPLACE_PLUGIN_BY_ID, KNOWN_ROUTES, REGISTERED_TOOLS, REGISTERED_GAMES, EMPTY_MARKETPLACE_INSTALL_STATE

- [ ] `src/lib/mcp/index.ts` 

- [ ] `src/lib/mcp/request-limits.server.ts` MCP_REQUEST_LIMITS

- [ ] `src/lib/mcp/tools/get-leaderboard.ts` daily_stats

- [ ] `src/lib/mcp/tools/get-my-profile.ts` profiles

- [ ] `src/lib/mcp/tools/list-my-workouts.ts` workouts

- [ ] `src/lib/mcp/tools/log-workout.ts` workouts

- [ ] `src/lib/menu-accent.ts` MENU_ACCENT_STORAGE_KEY, DEFAULT_MENU_ACCENT, MENU_ACCENTS, LIGHT_THEMES

- [ ] `src/lib/micro-challenge.ts` STORAGE_KEY

- [ ] `src/lib/mira-account-identity.ts` UUID

- [ ] `src/lib/mira-account-keys.functions.ts` 

- [ ] `src/lib/mira-account-keys.server.ts` 

- [ ] `src/lib/mira-action-cards.ts` MIRA_ACTION_SCHEMA_VERSION, MIRA_ACTION_MAX_TEXT, MIRA_WORKOUTS, LOCAL_TASK_PREFIX, LOCAL_NOTE_PREFIX, MIRA_ACTION_INSTRUCTIONS

- [ ] `src/lib/mira-action-confirmation.ts` 

- [ ] `src/lib/mira-action-display.ts` MIRA_ENTRY_DESTINATIONS

- [ ] `src/lib/mira-action-view.ts` SHORT_DAYS

- [ ] `src/lib/mira-actions.ts` 

- [ ] `src/lib/mira-activities.ts` 

- [ ] `src/lib/mira-activity-log.ts` MIRA_ACTIVITY_EVENT, ACTIVITY_KEY, ACTIVITY_MAX_ENTRIES, ACTIVITY_MAX_AGE_DAYS, KINDS, MIRA_ACTIVITY_KIND_LABELS

- [ ] `src/lib/mira-agent/definitions.ts` AGENT_AREAS, MAX_PLAN_STEPS, AGENT_TOOLS, ACTION_FORMS

- [ ] `src/lib/mira-agent/saved.ts` RHYTHMS, MAX_SAVED_TASKS

- [ ] `src/lib/mira-agent/session.ts` AGENT_STEP_LIMITS, EMPTY, MiraAgentSession

- [ ] `src/lib/mira-agent/tools.ts` MAX_PROPOSALS, MAX_ROWS, REACH, AREA_NAMES

- [ ] `src/lib/mira-alo-knowledge.ts` 

- [ ] `src/lib/mira-answer-markdown.ts` MIRA_CODE_LABELS

- [ ] `src/lib/mira-answer-sources.ts` 

- [ ] `src/lib/mira-app-file.ts` MIRA_APP_FILE_TYPE, MIRA_APP_FILE_VERSION, MIRA_APP_FILE_MAX_BYTES

- [ ] `src/lib/mira-attachments.ts` MIRA_MAX_ATTACHMENTS, MIRA_FILE_LIMIT, MIRA_TOTAL_LIMIT, MIRA_TEXT_FILE_LIMIT, MIRA_ATTACHMENT_TEXT_LIMIT, MIRA_IMAGE_ACCEPT, MIRA_FILE_ACCEPT, MIRA_GEMINI_FILE_ACCEPT

- [ ] `src/lib/mira-browser-agent.ts` CLICK_PATTERN, SITE_SEARCH_PATTERN

- [ ] `src/lib/mira-browser.ts` BROWSER_HANDOFF_TTL_MS, WEB_INTENT_PATTERNS, MIRA_WEB_TIMEOUT_MS

- [ ] `src/lib/mira-command.ts` MAX_BUNDLE, WORDS, NUMBER, TIME, SELF, WATER, SLEEP, SLEEP_SPAN, QUALITY, MOOD, MOODS, EXERCISES, WORKOUT, ALARM, ALARM_OFF, WEEKDAYS, DAY, ROUTINE, STATEMENT, WHEN, REMIND_FIRST, REMIND_LAST, SHOPPING, COUNTDOWN, GRADE, TOOL_NAMES, METRONOME, PLATES_FOR, FREE, OPEN

- [ ] `src/lib/mira-composer-submit.ts` 

- [ ] `src/lib/mira-computer-use.ts` MIRA_POINTER_EVENT, MIRA_POINTER_ROUTES, SPLIT_PATTERN

- [ ] `src/lib/mira-connectors.ts` 

- [ ] `src/lib/mira-context-presentation.ts` 

- [ ] `src/lib/mira-context-window.ts` MIRA_INPUT_MAX_CHARS, MIRA_SYSTEM_MAX_CHARS, MIRA_LOOKUP_MAX_CHARS, EARLIER_MAX_CHARS, EARLIER_MAX_MESSAGES, QUESTION_RESERVE, CUT, WORTHWHILE, CHAT_MAX_MESSAGES, CHAT_MAX_CHARS

- [ ] `src/lib/mira-conversation-review.ts` MIRA_REVIEW_PROMPTS, MIRA_REVIEW_SYSTEM

- [ ] `src/lib/mira-day-report.ts` MIRA_DAY_LABELS

- [ ] `src/lib/mira-device-control.functions.ts` CAPABILITIES, LEVELS, APPS, SETTINGS, KEYS, TOOLS

- [ ] `src/lib/mira-device-control.server.ts` RATE_LIMIT, RATE_WINDOW_MS, REQUEST_TIMEOUT_MS, MAX_RESPONSE_BYTES, CAPABILITIES, PERMISSION_LEVELS

- [ ] `src/lib/mira-device-control.ts` MIRA_DEVICE_CONTROL_STORAGE_KEY, DEVICE_CONTROL_GATEWAY_AVAILABLE, MIRA_DEVICE_CAPABILITIES, MIRA_PLATFORM_LABELS, DEFAULT_PERMISSIONS

- [ ] `src/lib/mira-document-workspace.ts` 

- [ ] `src/lib/mira-doing.ts` MIRA_HEALTH_EVENT

- [ ] `src/lib/mira-failure.ts` OFFLINE, UNREACHABLE, SIGNED_OUT, MIRA_ANSWER_CUT_OFF, MiraDraftUnusable

- [ ] `src/lib/mira-followup-suggestions.ts` 

- [ ] `src/lib/mira-github.functions.ts` SYSTEM, TOOLS

- [ ] `src/lib/mira-github.server.ts` REPO, INTERNAL, SECRET, SECRET_SEGMENT, LOCK, UUID, READ, MIRA_REF, WRITE_PATHS

- [ ] `src/lib/mira-handoff.ts` 

- [ ] `src/lib/mira-history-search.ts` 

- [ ] `src/lib/mira-home-admin-access.ts` 

- [ ] `src/lib/mira-inline-dictation.ts` MiraInlineDictationController, MiraComposerPressAndHold

- [ ] `src/lib/mira-interactions.ts` PC_CONFIGURATOR_SCHEMA_VERSION, PC_CONFIGURATOR_PROFILE_VERSION, PC_CONFIGURATOR_MIN_BUDGET, PC_CONFIGURATOR_MAX_BUDGET, PC_CONFIGURATOR_BUDGET_STEP, ALLOWED_KEYS, RESOLUTIONS, PRIORITIES

- [ ] `src/lib/mira-local-app-template.ts` MIRA_LOCAL_APP_TEMPLATE_LABEL, MIRA_LOCAL_APP_TEMPLATE_EXAMPLE

- [ ] `src/lib/mira-local-game-starter.ts` MIRA_LOCAL_GAME_STARTER_PROMPT

- [ ] `src/lib/mira-local-intent.ts` 

- [ ] `src/lib/mira-marketplace-drafts.ts` MIRA_DRAFT_VERSION_LIMIT, MIRA_DRAFT_HISTORY_BYTES

- [ ] `src/lib/mira-marketplace-reply.ts` 

- [ ] `src/lib/mira-mascot.ts` MIRA_MASCOTS, MIRA_MASCOT_EMOTIONS, DEFAULT_MIRA_MASCOT, MIRA_PET_NAME_MAX

- [ ] `src/lib/mira-memory-consent.ts` 

- [ ] `src/lib/mira-memory-delete-queue.ts` MAX_PENDING

- [ ] `src/lib/mira-memory-sync.ts` MIRA_MEMORY_TABLE, MIRA_MEMORY_MAX_NOTES

- [ ] `src/lib/mira-memory.ts` ENABLED_KEY, NOTES_KEY, MAX_NOTES, MAX_NOTE_LEN, MIRA_MEMORY_CHANGED

- [ ] `src/lib/mira-model-request.ts` MIRA_WORK_MODELS, MAX_CONVERSATION_CHARS, MAX_MESSAGES

- [ ] `src/lib/mira-model.functions.ts` WINDOW_MS, MAX_PER_WINDOW

- [ ] `src/lib/mira-model.server.ts` ADDRESS, MAX_OUTPUT, UNSIGNED

- [ ] `src/lib/mira-model.ts` MAX_SHARED_STEPS, MAX_TRIES

- [ ] `src/lib/mira-modes.ts` 

- [ ] `src/lib/mira-nexus-chat.ts` MIRA_NEXUS_THREAD_STORAGE_PREFIX

- [ ] `src/lib/mira-nexus-draft.ts` 

- [ ] `src/lib/mira-nexus-reply-draft.ts` MIRA_REPLY_DRAFT_SYSTEM, MAX_MESSAGES, MAX_CHARS

- [ ] `src/lib/mira-personal-app-view.ts` 

- [ ] `src/lib/mira-personal-apps.ts` 

- [ ] `src/lib/mira-personal-templates.ts` MIRA_PERSONAL_TEMPLATE_LIMIT

- [ ] `src/lib/mira-pictures.ts` 

- [ ] `src/lib/mira-playground.ts` PLAYGROUND_PART_LABELS, PLAYGROUND_GOAL_LIMIT, PLAYGROUND_STEPS, KEYWORDS, PLAYGROUND_IDEAS, PLAYGROUND_TEMPLATES

- [ ] `src/lib/mira-power-features.ts` MIRA_POWER_FEATURES, MIX_KEY, STYLE_PRESETS, DEBATE_ROLES, WORKFLOW_STEPS

- [ ] `src/lib/mira-power-runner.ts` 

- [ ] `src/lib/mira-product-knowledge.ts` ALO_PRODUCT_AREAS, PRODUCT_QUERY, TECH_QUERY

- [ ] `src/lib/mira-rate-limit.server.ts` RATE_WINDOW_MS, RATE_MAX_PER_WINDOW

- [ ] `src/lib/mira-reminder.ts` COMMAND

- [ ] `src/lib/mira-reply-preference-storage.ts` REPLY_PREFERENCES_EVENT

- [ ] `src/lib/mira-reply-preferences.ts` DEFAULT_MIRA_REPLY_PREFERENCES

- [ ] `src/lib/mira-response-deadline.ts` MIRA_PROVIDER_DEADLINE_MS, MIRA_AUTHORING_DEADLINE_MS, MIRA_CHAT_DEADLINE_MS, MIRA_CONTEXT_DEADLINE_MS, MiraResponseTimeout

- [ ] `src/lib/mira-response-policy.ts` MIRA_BASE_SYSTEM_PROMPT, EXPLICIT_CODE_REQUEST, EXPLICIT_SOURCE_WORD, NEGATED_CODE_REQUEST

- [ ] `src/lib/mira-reveal-plan.ts` SENTENCE_END, MAX_SENTENCE_PAUSE_MS

- [ ] `src/lib/mira-runs.ts` 

- [ ] `src/lib/mira-session-activity.ts` 

- [ ] `src/lib/mira-settings-state.ts` LENGTH, ADDRESS, TONE

- [ ] `src/lib/mira-site.ts` 

- [ ] `src/lib/mira-sports-briefing.ts` MIRA_SPORTS_BRIEFING_SYSTEM, MIRA_MATCH_BRIEFING_SYSTEM, MAX_TABLE_ROWS, MAX_MATCHES_PER_GROUP, MAX_CONTEXT_CHARS

- [ ] `src/lib/mira-start.ts` PAGE_QUESTIONS, MIRA_SKILLS

- [ ] `src/lib/mira-support-help.ts` 

- [ ] `src/lib/mira-temporary-chat.ts` PREFIX

- [ ] `src/lib/mira-toolbox.ts` CHAPTERS, BUILDING, MAX_CHAPTERS, STAND, RULES

- [ ] `src/lib/mira-tutorials.ts` MIRA_TUTORIAL_EVENT, HOW_CUES, TOUR_KEYWORDS

- [ ] `src/lib/mira-usage.ts` MIRA_USAGE_EVENT, USAGE_KEY, USAGE_MAX_ENTRIES, USAGE_MAX_AGE_DAYS

- [ ] `src/lib/mira-visual-answer.ts` MIRA_VISUAL_SCHEMA_VERSION, MIRA_VISUAL_MAX_ITEMS, MIRA_VISUAL_MAX_LIST_ITEMS, MIRA_VISUAL_MAX_VALUE, UNITS, MIRA_VISUAL_INSTRUCTIONS

- [ ] `src/lib/mira-voice-conversation.ts` RECOGNITION_RESTART_MS, END_OF_UTTERANCE_MS, BROWSER_START_TIMEOUT_MS, INTERRUPTION_COMMANDS, MiraVoiceConversationController, Constructor

- [ ] `src/lib/mira-voice-session.ts` CLOSED, SMALL_STATUS

- [ ] `src/lib/mira-voice-transcript.ts` EMPTY

- [ ] `src/lib/mira-voice.ts` EMOJI, GERMAN_SHORT, MAX_PIECE, NO_END, MIRA_TEMPOS, MIRA_VOICE_EVENT, DEFAULT_CHOICE, NATURAL, ROBOTIC

- [ ] `src/lib/mira-work-selection.ts` 

- [ ] `src/lib/mira-workbench.ts` MIRA_WORKBENCH_MAX_SOURCE_CHARS, MIRA_WORKBENCH_TOOLS

- [ ] `src/lib/module-load-error.ts` 

- [ ] `src/lib/module-navigation.ts` ALO_MODULES, ALO_SWIPE_SCREENS, INTERACTIVE_TARGETS

- [ ] `src/lib/module-swipe-gesture.ts` 

- [ ] `src/lib/module-swipe-transition.ts` 

- [ ] `src/lib/muscles.ts` MUSCLES, MUSCLE_IDS, WORKED, EXERCISE_FOR, DAY

- [ ] `src/lib/native-mira-transport.ts` MAX_BYTES

- [ ] `src/lib/native-mira.server.ts` 

- [ ] `src/lib/navigation-layout.ts` NAVIGATION_LAYOUTS, DEFAULT_NAVIGATION_LAYOUT, STORAGE_KEY, VISIBILITY_KEY









- [ ] `src/lib/nexus-blind-vote.ts` 

- [ ] `src/lib/nexus-bubbles.ts` GROUP_GAP_MS, EMOJI_ONLY

- [ ] `src/lib/nexus-cloud.ts` SIGNED_URL_SECONDS

- [ ] `src/lib/nexus-conversation-view.ts` 

- [ ] `src/lib/nexus-friend-goals.ts` PREFIX, ID, DATE

- [ ] `src/lib/nexus-image-links.ts` KNOWN_HOSTS, PICTURE

- [ ] `src/lib/nexus-images.ts` CHAT_IMAGE_BUCKET, CHAT_IMAGE_MAX_BYTES, CHAT_IMAGE_MAX_EDGE, CHAT_IMAGE_KEEP_BYTES, CHAT_IMAGE_TYPES, EXTENSION, PATH_PATTERN, CHAT_FILE_TYPES, FILE_PATH_PATTERN

- [ ] `src/lib/nexus-inbox-cloud.ts` 

- [ ] `src/lib/nexus-inbox.ts` NEXUS_UNREAD_LIMIT

- [ ] `src/lib/nexus-media-inventory.ts` NEXUS_LARGE_MEDIA_BYTES

- [ ] `src/lib/nexus-message-favorites.ts` NEXUS_FAVORITES_CHANGED

- [ ] `src/lib/nexus-message-search.ts` NEXUS_SEARCH_LIMIT, RESULT_LIMIT

- [ ] `src/lib/nexus-notifications.functions.ts` messages, conversation_members

- [ ] `src/lib/nexus-notifications.ts` 

- [ ] `src/lib/nexus-outbox.ts` NEXUS_MESSAGE_LIMIT

- [ ] `src/lib/nexus-party.ts` 

- [ ] `src/lib/nexus-press.ts` NEXUS_HOLD_MS, NEXUS_REPLY_PULL, SLOP, EDGE, NEXUS_PRESS_IDLE

- [ ] `src/lib/nexus-private-plans.ts` 

- [ ] `src/lib/nexus-reaction-intent.ts` 

- [ ] `src/lib/nexus-room-planning.ts` ROOM_PLAN_KINDS

- [ ] `src/lib/nexus-room-poll.ts` 

- [ ] `src/lib/nexus-scroll.ts` 

- [ ] `src/lib/nexus-secret-drop.ts` 

- [ ] `src/lib/nexus-shared-pins.ts` 

- [ ] `src/lib/nexus-text.ts` MARKS, LINK, WORD

- [ ] `src/lib/nexus-together.ts` 

- [ ] `src/lib/nexus-video-embeds.ts` URL_RE, TRAILING_PUNCT_RE, YOUTUBE_ID, VIMEO_ID, YOUTUBE_HOSTS, YOUTUBE_PLAYER_HOSTS

- [ ] `src/lib/nexus-video-preview.functions.ts` PER_MINUTE, KEPT, KEEP_MS

- [ ] `src/lib/nexus-video-preview.server.ts` POSTER_LIMIT, POSTER_HOSTS, POSTER_TYPES

- [ ] `src/lib/nexus-voice-recording.ts` NEXUS_VOICE_MAX_BYTES, NEXUS_VOICE_MAX_MS

- [ ] `src/lib/nexus.ts` NEXUS_CHAT_URL

- [ ] `src/lib/notification-permission-status.ts` 

- [ ] `src/lib/notifications.ts` LAST_KEY

- [ ] `src/lib/offline-queue.ts` DB_NAME, STORE, EVENT

- [ ] `src/lib/open-choices.ts` 

- [ ] `src/lib/page-data.ts` 

- [ ] `src/lib/page-memory.ts` PAGE_MEMORY_MS

- [ ] `src/lib/page-refresh.ts` PULL_ARM, SLOP

- [ ] `src/lib/personal-tests.ts` MAX_REPS_LIMIT, MAX_TEST_NOTE

- [ ] `src/lib/pet-life.ts` PET_JOINS, PET_STAGES

- [ ] `src/lib/photo-copy.ts` 

- [ ] `src/lib/postfach-copy.ts` 

- [ ] `src/lib/postfach-date.ts` GROUPS

- [ ] `src/lib/postfach-navigation.ts` POSTFACH_SECTIONS

- [ ] `src/lib/postfach-search.ts` 

- [ ] `src/lib/pr-celebrate.ts` 

- [ ] `src/lib/private-engagement.ts` PRIVATE_ENGAGEMENT_PREFIX

- [ ] `src/lib/private-friend-groups.ts` FRIEND_GROUPS_CHANGED

- [ ] `src/lib/private-game-access-policy.ts` 

- [ ] `src/lib/private-game-menu-bridge.ts` MENU_UI, MENU_CSS

- [ ] `src/lib/private-game-policy.ts` PRIVATE_GAME_IDS

- [ ] `src/lib/private-game.functions.ts` 

- [ ] `src/lib/profile-settings.ts` PROFILE_SETTINGS_CATEGORIES, PROFILE_SETTINGS_GROUPS

- [ ] `src/lib/profile-trophies.ts` 

- [ ] `src/lib/programs.ts` LEVEL_LABEL, FOCUS_LABEL

- [ ] `src/lib/public-profile-backend.ts` 

- [ ] `src/lib/public-profile.functions.ts` 

- [ ] `src/lib/push-notifications.server.ts` VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, GCM_API_KEY, push_subscriptions

- [ ] `src/lib/push-settings-state.ts` PUSH_OWNER_KEY

- [ ] `src/lib/pushup-plan.ts` PUSHUP_REST_SECONDS, MIN_BASE_REPS

- [ ] `src/lib/quick-capture-export.ts` 

- [ ] `src/lib/race.ts` RACES, RACE_PARTS

- [ ] `src/lib/readiness.ts` HISTORY_KEY

- [ ] `src/lib/recovery-calendar.ts` JOINT_LABELS, JOINT_ICONS

- [ ] `src/lib/reminder-preferences.ts` DEFAULT_REMINDER_TIME

- [ ] `src/lib/remote-device-selection.ts` 

- [ ] `src/lib/remote.functions.ts` DEVICE_ID_PATTERN, device_commands, REMOTE_ROUTE_CATALOG

- [ ] `src/lib/reported-task.ts` 

- [ ] `src/lib/rest-timer.ts` 

- [ ] `src/lib/rewards.ts` FRAMES, ACCENTS, NAMES

- [ ] `src/lib/run-draft.ts` OPEN_FOR_MS

- [ ] `src/lib/run-track.ts` MAX_ACCURACY_M, MIN_RUN_M, MAX_SPEED, PATH_LIMIT, RADIUS, RAD, ACCELERATION, GAP_MS

- [ ] `src/lib/runware-client.ts` RUNWARE_IMAGE_LIMIT, RUNWARE_IMAGE_TYPES

- [ ] `src/lib/runware.functions.ts` 

- [ ] `src/lib/runware.server.ts` API_URL, REQUEST_TIMEOUT_MS, IDEMPOTENCY_TTL_MS, RATE_WINDOW_MS, MAX_PER_WINDOW, MAX_PROMPT_LENGTH, MAX_DATA_URI_BYTES, REQUEST_ID_RE, SAFE_MESSAGES

- [ ] `src/lib/runware.ts` RUNWARE_CAPABILITIES, RUNWARE_MODELS, Response, RUNWARE_TEXT_STREAMING_AVAILABLE, RUNWARE_TEXT_STREAMING_REASON, RUNWARE_COST_LIMIT_AVAILABLE, RUNWARE_COST_LIMIT_REASON

- [ ] `src/lib/safe-next.ts` REDIRECT_BASE

- [ ] `src/lib/save-json-file.ts` 

- [ ] `src/lib/school-tools.ts` 

- [ ] `src/lib/screen-awake.ts` 

- [ ] `src/lib/search-commands.ts` CATALOGUE

- [ ] `src/lib/search-recent.ts` SEARCH_RECENT_MAX, MAX_QUERY_LENGTH, MAX_STORED_BYTES

- [ ] `src/lib/sensitive-storage.ts` GLOBAL_SECRET_KEYS, PREFIX_KEYS

- [ ] `src/lib/server-fn-fetch.ts` OWN_ANSWER

- [ ] `src/lib/settings-state.ts` SETTINGS_TURNS

- [ ] `src/lib/shared-apinex.server.ts` AAD

- [ ] `src/lib/shared-in-page.ts` BODY_LIMIT

- [ ] `src/lib/shared-in.ts` SHARED_IN_PATH, SHARED_IN_KEY, SHARED_IN_LIMIT

- [ ] `src/lib/shared-interests.ts` INTEREST_PREFIX

- [ ] `src/lib/shared-period.ts` 

- [ ] `src/lib/shopping.ts` AISLES, OTHER_AISLE

- [ ] `src/lib/skip-to-content.ts` CONTENT

- [ ] `src/lib/sleep-insights.ts` 

- [ ] `src/lib/sleep-log.ts` SLEEP_GOAL_HOURS, QUALITY_LABELS

- [ ] `src/lib/sleep-recovery-overview.ts` 

- [ ] `src/lib/smartwatch-sync.ts` 

- [ ] `src/lib/smartwatch.ts` DEVICES_KEY, SNAPSHOT_KEY, WATCH_BRANDS

- [ ] `src/lib/social.ts` FALLBACK, REASONS, ABSENT, REPORT_REASONS, XP_REASONS

- [ ] `src/lib/space-schedule.ts` SPACE_IDS, DEFAULT_SPACES

- [ ] `src/lib/spaces.ts` SPACES, EVENT

- [ ] `src/lib/sports-badges.ts` WIKIMEDIA_WIDTHS, GENERIC, RESERVE, TEAM_LISTS

- [ ] `src/lib/sports-catalog.ts` AREAS, ORDER

- [ ] `src/lib/sports-days.ts` LIVE_SHORT

- [ ] `src/lib/sports-refresh-status.ts` 

- [ ] `src/lib/sports-store.ts` FRESH_MS, PARALLEL, LOADING, SPORTS_REFRESH_INTERVAL_MS

- [ ] `src/lib/squat-form.ts` STANDING, HALF, DEEP

- [ ] `src/lib/standings.ts` 

- [ ] `src/lib/start-script.ts` 

- [ ] `src/lib/stat-card-trend.ts` 

- [ ] `src/lib/stockfish-local.ts` 

- [ ] `src/lib/strength-rank.ts` LIFTS, RANKS

- [ ] `src/lib/studio-mail.server.ts` Rejected

- [ ] `src/lib/studio-media.ts` 

- [ ] `src/lib/studio-project.functions.ts` 

- [ ] `src/lib/studio-project.server.ts` 

- [ ] `src/lib/studio-travel.ts` 

- [ ] `src/lib/studio.ts` SKETCH

- [ ] `src/lib/super-ai-tools.ts` PERSONAS, SUPER_TOOLS, SESSIONS_KEY, PERSONA_KEY, FAV_PROMPTS_KEY

- [ ] `src/lib/super-ai.functions.ts` MAX_INPUT_CHARS, MAX_API_KEY_CHARS, OPENROUTER_MODEL

- [ ] `src/lib/swipe-row.ts` SWIPE_ARM, SLOP, EDGE, SWIPE_IDLE

- [ ] `src/lib/task-notifications.ts` DAY_MS, TASK_NOTIFICATION_URL

- [ ] `src/lib/tasks.ts` TASKS_STORAGE_PREFIX, TITLE_MAX, TASKS_MAX

- [ ] `src/lib/theme-account-favorites.ts` LEGACY_THEME_FAVORITES_KEY

- [ ] `src/lib/theme-choice-state.ts` THEME_CHOICE_KEY

- [ ] `src/lib/theme-choice.ts` profiles

- [ ] `src/lib/theme.ts` THEMES, DEFAULT_THEME, STORAGE_KEY, THEME_MODE_STORAGE_KEY, CUSTOM_ACCENT_STORAGE_KEY, CANVAS

- [ ] `src/lib/tiktok-player-state.ts` TIKTOK_PLAYER_TIMEOUT_MS

- [ ] `src/lib/tiktok-preview.server.ts` 

- [ ] `src/lib/timetable-calendar-file.ts` 

- [ ] `src/lib/timetable-duplicate.ts` 

- [ ] `src/lib/timetable-preview.ts` 

- [ ] `src/lib/timetable-search.ts` 

- [ ] `src/lib/timetable.ts` TIMETABLE_STORAGE_PREFIX, TIMETABLE_DAYS, TIME_PATTERN, TITLE_MAX, ROOM_MAX, TIMETABLE_TEACHER_MAX, TIMETABLE_ENTRIES_MAX

- [ ] `src/lib/tool-groups.ts` TOOL_GROUPS, RECENT

- [ ] `src/lib/training-dates.ts` 

- [ ] `src/lib/training-review.ts` 

- [ ] `src/lib/training-streak.ts` STREAK_COLUMNS, DAY_MS

- [ ] `src/lib/training-studio.ts` DEFAULT_TRAINING_STUDIO_GOALS, STORAGE_PREFIX, MAX_COUNT, DAY_MS, GROUP_ORDER, GROUP_LABELS, WEEKDAYS

- [ ] `src/lib/training-tools.ts` REP_RANGES, PLATES, MOVES, WARMUPS, BPM

- [ ] `src/lib/tutorial-search.ts` 

- [ ] `src/lib/tutorials.ts` MAIN_TUTORIAL_ID, MAIN_TUTORIAL, APP_TUTORIALS, ALL_TUTORIALS, EMPTY_TUTORIAL_STATE, MAX_COMPLETED, MAX_STATE_BYTES, LEGACY_TOUR_KEY_PREFIX

- [ ] `src/lib/undo-scope.ts` 

- [ ] `src/lib/undo.ts` UNDO_OFFER_EVENT, UNDO_TIME

- [ ] `src/lib/universe.ts` PLANETS, ORBITS, FRIEND_ORBIT, MAX_FRIENDS, TILT, REACH, LOOKS

- [ ] `src/lib/use-device-look.ts` A11Y_EVENT, EVENTS

- [ ] `src/lib/use-device-voices.ts` NO_VOICES


- [ ] `src/lib/use-private-game-access.ts` AUTH_IDENTITY_EVENTS

- [ ] `src/lib/use-work-memory.ts` 

- [ ] `src/lib/utils.ts` 

- [ ] `src/lib/vapid.ts` VAPID_KEY_CONFIGURATION_ERROR, BASE64URL_PATTERN

- [ ] `src/lib/verified-season-pass.ts` FREE_PASS_MILESTONES

- [ ] `src/lib/viewport-height.ts` KEYBOARD_MIN_HEIGHT, NOT_TYPED

- [ ] `src/lib/voice.ts` VOICE_KEY

- [ ] `src/lib/week-bloom.ts` 

- [ ] `src/lib/weekly-volume-chart.ts` WEEKLY_VOLUME_CHART_GEOMETRY

- [ ] `src/lib/weight-units.ts` LEGACY_WEIGHT_UNIT_KEY, KG_PER_LB

- [ ] `src/lib/whole-words.ts` 

- [ ] `src/lib/work-memory.ts` NOTHING

- [ ] `src/lib/work-steps.ts` 

- [ ] `src/lib/workout-history.ts` WORKOUT_HISTORY_RANGES, STANDARD_EXERCISES

- [ ] `src/lib/workout-log.ts` 

- [ ] `src/lib/workout-plans.ts` 

- [ ] `src/lib/workout-ring.ts` 

- [ ] `src/lib/workout-save.ts` 

- [ ] `src/lib/workout-session.ts` 

- [ ] `src/lib/workout-ui.ts` 

- [ ] `src/lib/workout-wheel.ts` WHEEL_LEVELS, FIELDS, FACTOR

- [ ] `src/lib/workspace-tool-search.ts` 

- [ ] `src/lib/world.ts` WORLD_THINGS, WORLD

- [ ] `src/platform/navigation/browser-navigation-guard.ts` 

- [ ] `src/routeTree.gen.ts` AuthenticatedRouteRoute, AuthRoute, FootballRoute, MarketplaceRoute, McpRoute, SportsRoute, Char91DotmcpChar93ListToolsRoute, Char91DotwellKnownChar93AssetlinksChar91DotChar93jsonRoute, Char91DotwellKnownChar93OauthProtectedResourceRoute, AuthenticatedIndexRoute, AuthenticatedAdminRoute, AuthenticatedAiRoute, AuthenticatedAlarmRoute, AuthenticatedAloCodeRoute, AuthenticatedAreasRoute, AuthenticatedBattleLeagueRoute, AuthenticatedBrowserRoute, AuthenticatedCalisthenicsRoute, AuthenticatedChatRoute, AuthenticatedClubsRoute, AuthenticatedCoachRoute, AuthenticatedDashboardRoute, AuthenticatedExercisesRoute, AuthenticatedGamesRoute, AuthenticatedGta6Route, AuthenticatedHealthRoute, AuthenticatedLeaderboardRoute, AuthenticatedMiraAgentRoute, AuthenticatedMiraDevicesRoute, AuthenticatedPostfachRoute, AuthenticatedProfileRoute, AuthenticatedProgramsRoute, AuthenticatedRunRoute, AuthenticatedSeasonRoute, AuthenticatedSharedRoute, AuthenticatedToolsRoute, AuthenticatedTrainingRoute, MatchMatchIdRoute, USlugRoute, DotlovableOauthConsentRoute, Char91DotmcpChar93InvokeToolToolRoute, AuthenticatedBattleIndexRoute, AuthenticatedBattleIdRoute, AuthenticatedCaliWorkoutSkillIdRoute, AuthenticatedSettingsCategoryRoute, AuthenticatedWorkoutExerciseIdRoute, AuthenticatedSettingsAppsAppIdRoute, AuthenticatedRouteRouteChildren, AuthenticatedRouteRouteWithChildren

- [ ] `src/routes/[.mcp]/invoke-tool/$tool.ts` Route, /.mcp/invoke-tool/$tool

- [ ] `src/routes/[.mcp]/list-tools.ts` Route, /.mcp/list-tools

- [ ] `src/routes/[.well-known]/assetlinks[.]json.ts` SHA256_FINGERPRINTS, Route, /.well-known/assetlinks.json

- [ ] `src/routes/[.well-known]/oauth-protected-resource.ts` Route, /.well-known/oauth-protected-resource

- [ ] `src/routes/mcp.ts` Route, /mcp

- [ ] `src/server.ts` 

- [ ] `src/start.ts` 

- [ ] `src/virtual-modules.d.ts` 

## Design

- [ ] `src/adaptive-layout.css` 

- [ ] `src/ai-reference.css` 

- [ ] `src/ai-responsive.css` 

- [ ] `src/alo-alarm-compact.css` 

- [ ] `src/alo-alive.css` 

- [ ] `src/alo-battle-league-compact.css` 

- [ ] `src/alo-choices.css` 

- [ ] `src/alo-clubs-compact.css` 

- [ ] `src/alo-compact-list.css` 

- [ ] `src/alo-dock-folders.css` 

- [ ] `src/alo-fields.css` 

- [ ] `src/alo-folds.css` 

- [ ] `src/alo-frames.css` 

- [ ] `src/alo-game-page.css` 

- [ ] `src/alo-header-layout.css` 

- [ ] `src/alo-health-compact.css` 

- [ ] `src/alo-horizon.css` 

- [ ] `src/alo-interaction.css` 

- [ ] `src/alo-library-polish.css` 

- [ ] `src/alo-mobile-shell.css` 

- [ ] `src/alo-mobile.css` 

- [ ] `src/alo-motion-tokens.css` 

- [ ] `src/alo-motion.css` 

- [ ] `src/alo-page-sidebar.css` 

- [ ] `src/alo-pages.css` 

- [ ] `src/alo-popups.css` 

- [ ] `src/alo-rank-compact.css` 

- [ ] `src/alo-run-compact.css` 

- [ ] `src/alo-season-compact.css` 

- [ ] `src/alo-sitewide-redesign.css` 

- [ ] `src/alo-system-chrome.css` 

- [ ] `src/alo-tool-shelves.css` 

- [ ] `src/alo-typing.css` 

- [ ] `src/alo-visual-refresh.css` 

- [ ] `src/alo-wide.css` 

- [ ] `src/alo-workspace.css` 

- [ ] `src/community-reference.css` 

- [ ] `src/components/admin/leitstelle-inbox.css` 

- [ ] `src/components/ai-provider-settings.css` 

- [ ] `src/components/alarm/alarm.css` 

- [ ] `src/components/alarm/time-wheel.css` 

- [ ] `src/components/alo/alo-artwork.css` 

- [ ] `src/components/alo/alo-disclosure-summary.css` 

- [ ] `src/components/alo/alo-empty-state.css` 

- [ ] `src/components/alo/alo-lazy-part.css` 

- [ ] `src/components/alo/alo-load-problem.css` 

- [ ] `src/components/alo/alo-note-list.css` 

- [ ] `src/components/alo/alo-page-header.css` 

- [ ] `src/components/alo/alo-start-frame.css` 

- [ ] `src/components/alo/alo-stats-card.css` 

- [ ] `src/components/alo/app-icon.css` 

- [ ] `src/components/alo/app-library.css` 

- [ ] `src/components/alo/island.css` 

- [ ] `src/components/alo/mira-handoff.css` 

- [ ] `src/components/alo/personal-calendar.css` 

- [ ] `src/components/alo/pull-to-refresh.css` 

- [ ] `src/components/alo/search-commands.css` 

- [ ] `src/components/alo/shared-in.css` 

- [ ] `src/components/alo/swipe-row.css` 

- [ ] `src/components/alo/undo-bar.css` 

- [ ] `src/components/alo-activities.css` 

- [ ] `src/components/alo-code/alo-code.css` 

- [ ] `src/components/browser/alo-browser.css` 

- [ ] `src/components/calisthenics/calisthenics.css` 

- [ ] `src/components/call-network-check.css` 

- [ ] `src/components/chat/nexus-chat.css` 

- [ ] `src/components/chat/nexus-media.css` 

- [ ] `src/components/chess/chess-photo-analysis.css` 

- [ ] `src/components/clubs/club-feed.css` 

- [ ] `src/components/coach-panel.css` 

- [ ] `src/components/compete/battle-arena.css` 

- [ ] `src/components/compete/battle-parts.css` 

- [ ] `src/components/compete/person-avatar.css` 

- [ ] `src/components/compete/reward-shop.css` 

- [ ] `src/components/compete/standings.css` 

- [ ] `src/components/darts-distance.css` 

- [ ] `src/components/darts-throw-stage.css` 

- [ ] `src/components/devices/devices.css` 

- [ ] `src/components/film/film.css` 

- [ ] `src/components/film/scenes.css` 

- [ ] `src/components/friends/friend-pass.css` 

- [ ] `src/components/friends/friend-row.css` 

- [ ] `src/components/games/game-covers.css` 

- [ ] `src/components/gta/gta6-import.css` 

- [ ] `src/components/gta/hub.css` 

- [ ] `src/components/gta/leonida-scene.css` 

- [ ] `src/components/gta/place-explorer.css` 

- [ ] `src/components/health/health-day.css` 

- [ ] `src/components/health/health-days.css` 

- [ ] `src/components/health/health-motion.css` 

- [ ] `src/components/health/health-today.css` 

- [ ] `src/components/health/sleep-week-chart.css` 

- [ ] `src/components/health/week-bloom.css` 

- [ ] `src/components/home/day-line.css` 

- [ ] `src/components/home/spaces.css` 

- [ ] `src/components/marketplace/marketplace-compact.css` 

- [ ] `src/components/mira/MiraActions.css` 

- [ ] `src/components/mira/MiraLocal.css` 

- [ ] `src/components/mira/mira-card.css` 

- [ ] `src/components/mira/mira-chat.css` 

- [ ] `src/components/mira/mira-creating.css` 

- [ ] `src/components/mira/mira-mark.css` 

- [ ] `src/components/mira/mira-modes.css` 

- [ ] `src/components/mira/mira-playground.css` 

- [ ] `src/components/mira/mira-settings.css` 

- [ ] `src/components/mira/mira-start.css` 

- [ ] `src/components/mira/mira-voice-settings.css` 

- [ ] `src/components/mira/pet.css` 

- [ ] `src/components/mira/studio-inbox.css` 

- [ ] `src/components/mira-agent/mira-agent.css` 

- [ ] `src/components/postfach/postfach-filter-bar.css` 

- [ ] `src/components/postfach/postfach.css` 

- [ ] `src/components/profile/life-look.css` 

- [ ] `src/components/profile/profile-hero.css` 

- [ ] `src/components/programs/programs.css` 

- [ ] `src/components/settings/alo-settings-surface.css` 

- [ ] `src/components/settings/game-menu-preferences.css` 

- [ ] `src/components/settings/settings-pieces.css` 

- [ ] `src/components/settings/settings-window.css` 

- [ ] `src/components/sports/alo-sports.css` 

- [ ] `src/components/start/try-alo.css` 

- [ ] `src/components/studio/studio.css` 

- [ ] `src/components/tools/arcade.css` 

- [ ] `src/components/tools/boss.css` 

- [ ] `src/components/tools/capsule.css` 

- [ ] `src/components/tools/food.css` 

- [ ] `src/components/tools/life.css` 

- [ ] `src/components/tools/muscles.css` 

- [ ] `src/components/tools/race.css` 

- [ ] `src/components/tools/tool-row.css` 

- [ ] `src/components/tools/tools.css` 

- [ ] `src/components/tools/universe.css` 

- [ ] `src/components/tools/wheel.css` 

- [ ] `src/components/tools/world.css` 

- [ ] `src/components/training/coach-chat.css` 

- [ ] `src/components/training/exercise-figure.css` 

- [ ] `src/components/training/exercise-library.css` 

- [ ] `src/components/training/exercise-tone.css` 

- [ ] `src/components/training/ghost-track.css` 

- [ ] `src/components/training/today-plan.css` 

- [ ] `src/components/training/training-review.css` 

- [ ] `src/components/training/training-session.css` 

- [ ] `src/components/training/workout-log.css` 

- [ ] `src/components/training/workout-result.css` 

- [ ] `src/components/training/workout-ring.css` 

- [ ] `src/components/tutorial/first-steps.css` 

- [ ] `src/components/ui/sonner.css` 

- [ ] `src/components/work/work.css` 

- [ ] `src/gta-garage-poster.css` 

- [ ] `src/health-reference.css` 

- [ ] `src/mira-attachments.css` 

- [ ] `src/mira-chat-design.css` 

- [ ] `src/mira-history-polish.css` 

- [ ] `src/mira-home-overlay.css` 

- [ ] `src/mira-immersive.css` 

- [ ] `src/mira-inline-dictation.css` 

- [ ] `src/mira-mascot.css` 

- [ ] `src/mira-pr52-design.css` 

- [ ] `src/mira-voice.css` 

- [ ] `src/module-menu.css` 

- [ ] `src/module-swipe.css` 

- [ ] `src/sport.css` 

- [ ] `src/studio-activity.css` 

- [ ] `src/studio-appearance.css` 

- [ ] `src/studio-chat.css` 

- [ ] `src/studio-details.css` 

- [ ] `src/studio-feedback.css` 

- [ ] `src/studio-fitness.css` 

- [ ] `src/studio-home.css` 

- [ ] `src/studio-manage.css` 

- [ ] `src/studio-navigation.css` 

- [ ] `src/studio-settings.css` 

- [ ] `src/studio-social.css` 

- [ ] `src/studio-store.css` 

- [ ] `src/studio-subviews.css` 

- [ ] `src/studio-utilities.css` 

- [ ] `src/studio-welcome.css` 

- [ ] `src/studio-workspace.css` 

- [ ] `src/studio.css` 

- [ ] `src/styles.css` 

## Kataloge und Varianten

- [ ] app-registry.ts · settings

- [ ] app-registry.ts · sports

- [ ] app-registry.ts · football

- [ ] app-registry.ts · gta6

- [ ] app-registry.ts · health

- [ ] app-registry.ts · games

- [ ] app-registry.ts · marketplace

- [ ] app-registry.ts · browser

- [ ] app-registry.ts · mira

- [ ] app-registry.ts · nexus

- [ ] app-registry.ts · training

- [ ] app-registry.ts · tools

- [ ] app-registry.ts · home

- [ ] app-registry.ts · exercises

- [ ] app-registry.ts · programs

- [ ] app-registry.ts · calisthenics

- [ ] app-registry.ts · run

- [ ] app-registry.ts · season

- [ ] app-registry.ts · battle

- [ ] app-registry.ts · battle-league

- [ ] app-registry.ts · leaderboard

- [ ] app-registry.ts · clubs

- [ ] app-registry.ts · alarm

- [ ] app-registry.ts · admin

- [ ] games-catalog.ts · all

- [ ] games-catalog.ts · touch

- [ ] games-catalog.ts · keyboard

- [ ] games-catalog.ts · controller

- [ ] home-widget-registry.ts · health-today

- [ ] home-widget-registry.ts · fitness-week

- [ ] home-widget-registry.ts · daily-goal

- [ ] home-widget-registry.ts · nexus-unread

- [ ] home-widget-registry.ts · postfach-unread

- [ ] home-widget-registry.ts · ai-status

- [ ] home-widget-registry.ts · installed-apps

## Originalressourcen

- [ ] public/alo-apple-touch-icon.png

- [ ] public/alo-brand.jpg

- [ ] public/alo-icon-192.png

- [ ] public/alo-icon-512.png

- [ ] public/alo-wordmark.png

- [ ] public/favicon.png

- [ ] public/home-backgrounds/aurora.svg

- [ ] public/home-backgrounds/dawn.svg

- [ ] public/home-backgrounds/forest.svg

- [ ] public/home-backgrounds/ocean.svg

- [ ] public/shortcut-icons/browser-mask.png

- [ ] public/shortcut-icons/browser.png

- [ ] public/shortcut-icons/football.png

- [ ] public/shortcut-icons/games-mask.png

- [ ] public/shortcut-icons/games.png

- [ ] public/shortcut-icons/health-mask.png

- [ ] public/shortcut-icons/health.png

- [ ] public/shortcut-icons/marketplace-mask.png

- [ ] public/shortcut-icons/marketplace.png

- [ ] public/shortcut-icons/mira-mask.png

- [ ] public/shortcut-icons/mira.png

- [ ] public/shortcut-icons/nexus-mask.png

- [ ] public/shortcut-icons/nexus.png

- [ ] public/shortcut-icons/sports-mask.png

- [ ] public/shortcut-icons/sports.png

- [ ] public/shortcut-icons/training-mask.png

- [ ] public/shortcut-icons/training.png

- [ ] public/stockfish/COPYING.txt

- [ ] public/stockfish/SOURCE.txt

- [ ] public/stockfish/stockfish-19-lite-single.js

- [ ] public/stockfish/stockfish-19-lite-single.wasm

- [ ] public/sw.js

