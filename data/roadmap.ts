export type LabId = 'ab' | 'mmm' | 'reach' | 'incrementality';

export interface RoadmapTopic {
  id: string;
  title: string;
  question: string;
  formulaTag: string;
  buildExercise: string;
  labLink?: { id: LabId; label: string };
}

export interface RoadmapPhase {
  id: string;
  number: string;
  title: string;
  duration: string;
  focus: string;
  topics: RoadmapTopic[];
}

export const ROADMAP_PHASES: RoadmapPhase[] = [
  {
    id: 'foundations',
    number: 'Week 1–2',
    title: 'How numbers mislead',
    duration: 'Beginner',
    focus: 'Why averages lie, why small samples wobble, and how ads reach (and miss) real audiences.',
    topics: [
      {
        id: 'skew-distributions',
        title: 'Averages can lie',
        question: 'One VIP customer spends 50× the average. Does the "average order value" still describe your customers?',
        formulaTag: 'Mean vs. median · skew',
        buildExercise: 'List 20 order values, add one 50× outlier, and compare how the mean and median move.',
      },
      {
        id: 'reach-frequency',
        title: 'Reach and frequency',
        question: 'You buy 100 impressions per 100 people. Why does a third of the audience never see the ad?',
        formulaTag: 'Reach × frequency · negative binomial',
        buildExercise: 'Lab 03: serve impressions to an audience of 100, then switch on a frequency cap and compare reach.',
        labLink: { id: 'reach', label: 'Open Lab 03' },
      },
      {
        id: 'sampling-uncertainty',
        title: 'Small samples wobble',
        question: 'Monday\'s sign-up rate dropped from 3.4% to 2.8% on 400 visits. Is anything actually wrong?',
        formulaTag: 'Standard error · confidence intervals',
        buildExercise: 'Simulate 20 days of 400 visits with an unchanged 3.2% true rate and plot the daily rate.',
      },
      {
        id: 'ratio-metrics-simpson',
        title: 'Mix shifts flip conclusions',
        question: 'Campaign B wins on mobile and on desktop, yet loses overall. How?',
        formulaTag: 'Simpson\'s paradox',
        buildExercise: 'Split 1,000 visits between two devices with different conversion rates and re-weight the totals.',
      },
    ],
  },
  {
    id: 'experimentation',
    number: 'Week 3–4',
    title: 'Running trustworthy tests',
    duration: 'Beginner',
    focus: 'Decide when a winner is real, how long to run a test, and why peeking breaks everything.',
    topics: [
      {
        id: 'hypothesis-testing',
        title: 'Real difference or noise?',
        question: 'Version B is up 1.2 points after 300 visitors per version. Ship it?',
        formulaTag: 'z-test · p-value · significance',
        buildExercise: 'Lab 01: run tests at several sample sizes and watch the "chance it\'s noise" number settle.',
        labLink: { id: 'ab', label: 'Open Lab 01' },
      },
      {
        id: 'power-mde',
        title: 'Sample size and power',
        question: 'How many visitors do you need before a 10% improvement is even detectable?',
        formulaTag: 'Power · minimum detectable effect',
        buildExercise: 'In Lab 01, use the "Underpowered" and "Well-powered" presets with the same true advantage.',
        labLink: { id: 'ab', label: 'Open Lab 01' },
      },
      {
        id: 'peeking-sequential',
        title: 'Peeking inflates false positives',
        question: 'Checking results every hour and stopping when you are ahead — what does that do to your error rate?',
        formulaTag: 'Sequential testing · alpha spending',
        buildExercise: 'Pause Lab 01 each time one version leads by 3 points and record how often it later falls behind.',
      },
      {
        id: 'bayesian-ab',
        title: 'Updating a belief with data',
        question: 'What is the probability that B is better, given everything observed so far?',
        formulaTag: 'Beta-Binomial · posterior probability',
        buildExercise: 'After every 100 visitors in Lab 01, write down your estimated probability that B is better.',
      },
    ],
  },
  {
    id: 'causal',
    number: 'Week 5–6',
    title: 'Causality: did the ad do it?',
    duration: 'Intermediate',
    focus: 'Separate the sales the ad caused from the sales that would have happened anyway.',
    topics: [
      {
        id: 'selection-bias-holdouts',
        title: 'Holdout tests and iROAS',
        question: 'The platform reports 20 purchases. How many happened because of the ad?',
        formulaTag: 'Incrementality · holdout · iROAS',
        buildExercise: 'Lab 04: raise baseline purchase intent and watch reported and incremental purchases diverge.',
        labLink: { id: 'incrementality', label: 'Open Lab 04' },
      },
      {
        id: 'srm-checks',
        title: 'Sample-ratio mismatch checks',
        question: 'You asked for a 50/50 split and got 52/48. Is the randomiser broken?',
        formulaTag: 'Chi-square goodness of fit',
        buildExercise: 'Simulate 100 splits of 10,000 visitors into two groups and count how often the split is worse than 51/49.',
      },
      {
        id: 'did-geolift',
        title: 'Geo-lift tests',
        question: 'How do you measure a billboard or a TV campaign when you cannot randomise individuals?',
        formulaTag: 'Difference-in-differences · synthetic control',
        buildExercise: 'Simulate 20 regions with shared seasonality, switch the campaign on in 5, and compute the difference-in-differences.',
      },
    ],
  },
  {
    id: 'marketing-science',
    number: 'Week 7–10',
    title: 'Marketing science',
    duration: 'Intermediate',
    focus: 'Ad memory, saturation, budget allocation and the regularities that govern brand growth.',
    topics: [
      {
        id: 'mmm-adstock-hill',
        title: 'Adstock and saturation',
        question: 'Why does the tenth ad in a week do far less than the first, and why does last week\'s spend still sell?',
        formulaTag: 'Adstock · Hill curve · marginal ROAS',
        buildExercise: 'Lab 02: change memory retention and compare burst, pulsing and always-on schedules.',
        labLink: { id: 'mmm', label: 'Open Lab 02' },
      },
      {
        id: 'regression-confounding',
        title: 'Regression and confounders',
        question: 'Ice cream and sunscreen sales rise together. Does one cause the other?',
        formulaTag: 'OLS · omitted variable bias',
        buildExercise: 'Simulate 104 weeks where seasonality drives both search spend and sales; fit a model with and without a seasonality control.',
      },
      {
        id: 'clv-buy-till-you-die',
        title: 'Customer lifetime value',
        question: 'A customer has not returned for three months. Churned, or just between purchases?',
        formulaTag: 'Cohorts · BG/NBD · Gamma-Gamma',
        buildExercise: 'Simulate 12 months of repeat purchases for two cohorts and plot cumulative revenue against acquisition cost.',
      },
      {
        id: 'empirical-laws',
        title: 'How brands grow',
        question: 'Do big brands grow through loyal heavy buyers, or through many light buyers?',
        formulaTag: 'Double jeopardy · NBD-Dirichlet',
        buildExercise: 'Ask 30 people how many times they bought from three coffee brands in a month and count the one-time buyers.',
      },
    ],
  },
];

export const REFERENCE_SHELF = [
  {
    title: 'Trustworthy Online Controlled Experiments',
    author: 'Kohavi, Tang & Xu',
    type: 'Book · A/B testing',
    note: 'The practical reference on running fair tests, sample size, peeking and honest winners, written by the team behind Microsoft\'s experimentation platform.',
  },
  {
    title: 'Causal Inference for the Brave and True',
    author: 'Matheus Facure',
    type: 'Free online book · Python',
    note: 'A code-first tour of "would they have bought anyway?" questions, holdouts and geo-lift tests.',
  },
  {
    title: 'How Brands Grow',
    author: 'Byron Sharp',
    type: 'Book · Marketing science',
    note: 'Why brands grow mainly by reaching more light buyers rather than deepening loyalty.',
  },
  {
    title: 'Seeing Theory',
    author: 'Daniel Kunin (Brown University)',
    type: 'Free visual website',
    note: 'A visual introduction to probability and statistics — excellent inspiration for building your own interactive explanations.',
  },
  {
    title: 'Meta Robyn & Google Meridian',
    author: 'Open-source MMM guides',
    type: 'Free guides · media mix modeling',
    note: 'Production-grade adstock, saturation and budget allocation — the real-world version of Lab 02.',
  },
  {
    title: 'Bayesian Methods for Hackers',
    author: 'Cameron Davidson-Pilon',
    type: 'Free online book · Python',
    note: 'Learn to update beliefs with data through simulation rather than proofs.',
  },
];
