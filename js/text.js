// Every sentence the person reads. To add French: copy this object and translate the values.
const n = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const PER = { day: 'day', week: 'week', month: 'month' };
const THIS = { day: 'today', week: 'this week', month: 'this month' };

export const T = {
  locale: 'en-GB',
  appName: 'Vision board',
  tabs: { board: 'Board', goals: 'Goals', map: 'Map' },
  nav: 'Main',
  back: 'Back', close: 'Close', cancel: 'Cancel', undo: 'Undo', add: 'Add',
  oops: 'That did not work. Please try again.',
  noStart: 'The app could not open. Close it and open it again.',
  notKept: 'This browser is not keeping your goals. Keep a copy before you leave.',
  updateReady: 'A new version is ready.', updateNow: 'Refresh',

  // board
  addGoal: 'Add a goal',
  emptyTitle: 'What would make you happy this year?',
  emptyText: 'Write one goal. Add a photo of it. Look at it every day.',
  addFirst: 'Add my first goal',
  nextUp: c => `${n(c, 'goal', 'goals')} done. What’s next?`, nextUpText: 'Choose a goal from your list, or add a new one.', nextUpNew: 'Add a new goal when you feel like it.', seeDone: 'See what I have done',
  ideasTitle: 'Or start with one of these',
  ideas: ['Call my grandmother every week', 'Walk 5 km without stopping', 'Learn to bake bread'],
  pickTitle: 'Which goal do you want to start?',
  pickText: 'Choose up to three. The others wait on your list.',
  pickMore: 'Start another goal',
  seeAll: 'See my whole list',
  nextTitle: 'Next steps',
  boardLabel: 'My board',
  openGoal: t => `Open ${t}`,
  tick: t => `Tick: ${t}`,
  ticked: 'Well done.',
  unticked: 'Not ticked any more.',
  addSteps: 'Add a first step',
  allTicked: 'Every step is done.',
  stepsOf: (a, b) => `${a} of ${n(b, 'step', 'steps')}`,
  plusOne: '+1', plusLabel: t => `I did it once more: ${t}`,
  plusDone: 'Counted for today.', metNow: per => `Done for ${per === 'day' ? 'today' : THIS[per]}`,
  timesAll: (a, b) => `${a} of ${n(b, 'time', 'times')}`,
  brighter: 'Your photo gets brighter as you go.', ok: 'OK',
  timesThis: (c, per) => `${n(c, 'time', 'times')} ${THIS[per]}`,
  timesOf: (c, total, per) => `${c} of ${total} ${THIS[per]}`,
  until: d => `until ${d}`,
  lookTitle: 'How it looks', bigTitle: 'The big photo',
  layouts: { collage: 'Collage', grid: 'Grid', single: 'Big photo' },
  saveTitle: 'Keep it where you can see it',
  saveWallpaper: 'Make my phone background', saveA4: 'Print or save A4',
  installTitle: 'Keep this on your phone', installText: 'It opens like an app and works without internet.',
  install: 'Add to my phone',

  // repeat over
  overTitle: c => c ? `You did it ${n(c, 'time', 'times')}` : 'The time is up',
  overText: c => c ? 'Do you want to go again?' : 'Do you want to try again, or stop here?',
  again: d => `Go again until ${d}`, stop: 'Stop here', later: 'Decide later',
  againDone: 'Off you go again.', stopNone: 'It is back on your list.',

  // past date
  pastText: 'The date you picked has passed. That is fine.', newDate: 'Pick a new date', toList: 'Pause this goal',

  // goals
  goalsTitle: 'Goals',
  quickLabel: 'A new goal', quickHint: 'For example: learn to swim',
  quickAdded: 'Added to your list.', quickAddedR: r => `Added: ${n(r.times, 'time', 'times')} a ${PER[r.per]}.`, open: 'Open', needTitle: 'Write your goal first.',
  nowTitle: c => `Working on now (${c} of 3)`, listTitle: 'My list',
  nowEmpty: 'Nothing started yet. Open a goal and tap “Start this goal”.',
  listEmpty: 'Your list is empty. Write a goal above.',
  search: 'Search my goals', noMatch: 'No goal with these words.',
  slice: 'Get small steps from my AI', sliceWhy: 'For example ChatGPT, Claude or Gemini.',
  nSteps: c => n(c, 'step', 'steps'), by: d => `by ${d}`,
  rhythm: r => `${n(r.times, 'time', 'times')} a ${PER[r.per]}`,

  // backup
  backupTitle: 'Keep my goals safe',
  backupNever: 'Your goals are only on this device. You have no copy yet.',
  backupLast: d => `Last copy: ${d}.`,
  backupSave: 'Keep a copy', backupLoad: 'Bring back a copy', backupSaved: 'Copy saved.',
  restoreTitle: 'Bring back this copy?',
  restoreWhat: (d, g, p) => `Saved on ${d}. It has ${n(g, 'goal', 'goals')} and ${n(p, 'photo', 'photos')}.`,
  restoreWarn: c => c ? `It replaces the ${n(c, 'goal', 'goals')} on this device now.` : 'This device has no goals yet, so nothing is lost.',
  restoreGo: 'Yes, bring it back', restoreDone: 'Your copy is back.',
  backupBad: 'This file is not a copy from Vision board. Choose the file you saved from this app.',

  // deleted goals
  deletedTitle: 'Deleted goals', deletedText: d => `They wait here for ${d} days.`, deletedUntil: d => `You can bring it back until ${d}`, bringBack: 'Bring it back',
  restoredLater: 'It is back, on your list. Three goals are already going.',

  // new goal
  newTitle: 'New goal', newLabel: 'What do you want to do?', newGo: 'Add this goal', newAnother: 'Add, then write another', newAdded: t => `“${t}” is on your list.`, newRhythm: r => `${n(r.times, 'time', 'times')} a ${PER[r.per]}, for 1 month`,

  // goal page
  goalTitle: 'Your goal', photos: 'Photos',
  photoNone: 'Add a photo of what it will look like.',
  fromPhone: 'From my phone', fromDevice: 'From my computer', findOnline: 'Find online', drawn: 'Use a drawing',
  addPhotos: 'Add photos', makeCover: 'Show first', removePhoto: 'Remove this photo',
  photoN: (i, c) => `Photo ${i} of ${c}`,
  photosAdded: c => `${n(c, 'photo', 'photos')} added.`, photoRemoved: 'Photo removed.',
  adding: (i, c) => `Adding photo ${i} of ${c}…`,
  photoErr: { type: 'This file is not a photo.', decode: 'This photo could not be opened. Try another one.' },
  photoErrSome: c => `${n(c, 'file', 'files')} could not be added.`,
  credit: c => `Photo: ${[c.author, c.license].filter(Boolean).join(', ')}`, creditSource: 'Source',
  start: 'Start this goal', started: 'Started. It is on your board.', seeBoard: 'See it',
  didIt: 'I did it', didToday: 'I did it today', finishIt: 'Finish this goal',
  openTitle: c => `${n(c, 'step is', 'steps are')} still open`, openText: 'Finish anyway?', openYes: 'Yes, I did it', openNo: 'Not yet',
  back1: 'Back as it was.', reopen: 'Put back on my list', reopened: 'Back on your list.',
  backed: 'Paused. It waits on your list.',
  doneOn: d => `Done on ${d}`,
  fullTitle: 'You already have three goals going', fullText: 'Which one can wait a little? It keeps its steps and photos.',
  fullGo: t => `Let “${t}” wait`,
  steps: 'Steps', stepNew: 'Add a step', stepHint: 'One small thing', stepText: i => `Step ${i}`,
  editSteps: 'Change steps', editDone: 'Done', up: i => `Move step ${i} up`, down: i => `Move step ${i} down`, del: i => `Delete step ${i}`,
  stepGone: 'Step deleted.', stepKept: 'Your step was added.',
  tip: 'Tip from your AI', where: 'What can you do already?', answerHint: 'Write your answer here', whereHint: 'For example: I can run 3 km',
  aiAsks: 'Your AI asks', aiAfter: 'Write your answer, then copy the prompt again for better steps.', copyAgain: 'Copy prompt again',
  often: 'How often?', once: 'Once', several: 'Again and again',
  perName: { day: 'a day', week: 'a week', month: 'a month' }, perLegend: 'Each',
  times: c => n(c, 'time', 'times'), fewer: 'Fewer times', moreTimes: 'More times',
  untilWhen: 'Keep doing this for', fromStart: 'Counted from the day you start.', m1: '1 month', m3: '3 months', m6: '6 months', pick: 'Pick a date', pickDate: 'Date',
  when: 'By when?', week: 'This week', month: 'This month', in3: 'In 3 months', none: 'No date',
  hard: 'How hard is it?', level: { easy: 'Easy', medium: 'Medium', hard: 'Hard' },
  noteLabel: 'A few words about it', noteHint: 'Shown with the photo on your map',
  remove: 'Delete this goal', removed: 'Goal deleted.', restored: 'It is back.',
  history: 'Days you did it', takeBack: 'Remove the last one',

  // finish
  bravo: 'You did it', bravoTimes: c => `You did it ${n(c, 'time', 'times')}`, seeMap: 'See my map',

  // online photos
  onlineTitle: 'Find a photo', onlineLabel: 'Search for', onlineGo: 'Search', searching: 'Looking for photos…',
  more: 'Show more', choose: t => `Add this photo: ${t}`, chosen: 'Added', fetching: 'Adding…',
  onlineErr: {
    offline: 'You are offline. Connect to the internet, or use a drawing.',
    blocked: 'Photo search is not allowed here. Use a photo from your device, or a drawing.',
    limit: 'Too many searches just now. Wait a minute and try again.',
    none: 'No photo found. Try one simple word, like “beach”.',
    download: 'This photo could not be added. Choose another one.',
  },
  drawnTitle: 'Choose a drawing', drawnN: k => `Drawing: ${k}`,

  // save pictures
  previewTitle: { wallpaper: 'Your phone background', a4: 'Your A4 page' },
  drawing: 'Making your picture…', saveImage: 'Save picture', shareImage: 'Share', print: 'Print',
  howWallpaper: 'Save it, open it in your gallery, then choose “Set as wallpaper” in the menu.',
  howA4: 'The page fits a normal A4 sheet.',
  saved: { saved: 'Picture saved.', shared: 'Picture shared.', cancelled: 'Not saved.' },
  previewAlt: 'Preview of your board',

  // slicing
  sliceTitle: 'Small steps from my AI',
  s1: 'Which goals need small steps?', s1All: 'Choose all', s1None: 'Choose none',
  s1Go: c => c ? `Copy the prompt for ${n(c, 'goal', 'goals')}` : 'Choose a goal first', s1Empty: 'Add a goal first. Then your AI can find the steps.',
  s1Has: c => `already has ${n(c, 'step', 'steps')}`,
  s2: 'Ask your AI', s2Copied: 'The prompt is copied.', s2NotCopied: 'The prompt could not be copied for you. Select the text below and copy it.',
  s2List: ['Open your AI app, such as Claude, ChatGPT or Gemini.', 'Paste the prompt and send it.', 'Copy the whole answer and come back here.'],
  s2Copy: 'Copy the prompt again', s2Show: 'Show the prompt', s2Select: 'Select all', promptLabel: 'The prompt',
  s3: 'Put the answer here', pasteBtn: 'Paste the answer', pasteLabel: 'Answer from your AI', pasteNo: 'Touch and hold the box below, then choose Paste.',
  s3Go: 'See the steps',
  sliceErr: {
    prompt: 'This is the question, not the answer. Paste what your AI replied.',
    empty: 'There is no answer yet. Copy the answer from your AI, then paste it here.',
    noJson: 'These are not the steps we need. Copy the whole answer from your AI, not the prompt.',
    badJson: 'The answer looks cut off. Ask your AI to send it again, then copy all of it.',
    noGoals: 'This answer does not match your goals. Copy the prompt again and send it to your AI.',
  },
  s4: (i, c) => `Goal ${i} of ${c}`, accept: 'Keep these steps', acceptNo: 'Keep this', skip: 'Skip',
  sReplace: c => `This replaces the ${n(c, 'step', 'steps')} you have now.`,
  sSmall: 'This goal is already small. It needs no steps.',
  useRepeat: r => `Do it ${n(r.times, 'time', 'times')} a ${PER[r.per]}`, useDate: d => `Finish by ${d}`,
  sKept: t => `Steps saved for “${t}”.`,
  answer: 'Your answer', missing: c => `${n(c, 'goal is', 'goals are')} not in the answer. You can ask again later.`,
  sDone: c => c ? `${n(c, 'goal is', 'goals are')} ready` : 'Nothing was changed', sDoneText: 'You can change the steps at any time.', sFirst: 'First step:', sGoing: 'Started',
  sAsk: 'Ask again with my answers', sAskText: 'You answered a question. Your AI can now make better steps.',
  toGoals: 'Back to my goals', startOver: 'Choose other goals',

  // map
  mapTitle: 'What I have done', mapEmpty: 'Your finished goals will live here.', mapEmptyText: 'Each one keeps its photo and its date.',
  mapSave: 'Save as a picture',
  mapPick: 'Which goals go on the picture?', mapCount: c => c ? `${n(c, 'goal', 'goals')} on the picture` : 'Choose a goal first', mapNotes: 'Show descriptions',
  mapGo: 'Make the picture', mapReady: c => c === 1 ? 'Your picture' : `Your ${c} pictures`, mapOne: (i, c) => `Picture ${i} of ${c}`, mapAlt: c => `Map with ${n(c, 'goal', 'goals')}`,
  // words inside the map itself
  map: {
    locale: 'en-GB', label: 'Map of finished goals',
    help: 'Arrow keys move the map. Plus and minus zoom. Press Tab to go from goal to goal with the arrow keys.',
    zoomIn: 'Zoom in', zoomOut: 'Zoom out', all: 'See all', newest: 'Newest', empty: 'Your finished goals will live here.',
    times: c => n(c, 'time', 'times'), goals: c => `${n(c, 'goal', 'goals')} done`,
    part: (i, c, from, to) => `Part ${i} of ${c}: ${from === to ? from : `${from} to ${to}`}`,
    photos: 'Photos:', file: 'vision-board', filePart: (i, c) => `part-${i}-of-${c}`,
  },
};
