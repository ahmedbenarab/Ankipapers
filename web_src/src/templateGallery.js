// The templates that come with the app, for an empty paper (TemplateGallery.jsx).
// "{name}" becomes the paper's name. No prompt here is a card until it is
// filled in: a ">>" without an answer and a "+" without an item make nothing
// in Anki. The user's own templates are in core/templates.py.

export const GROUPS = ['Medicine', 'Study', 'Research', 'Thinking', 'Science & code']

// Each template's color, as "r, g, b".
const RED = '236, 112, 128'
const AMBER = '232, 168, 76'
const GREEN = '82, 184, 136'
const TEAL = '64, 182, 190'
const BLUE = '98, 154, 232'
const VIOLET = '160, 132, 232'
const GRAY = '142, 152, 170'

export const GALLERY = [
  {
    id: 'disease', group: 'Medicine', name: 'Disease', icon: 'heart', tint: RED, example: 'Asthma',
    about: 'From definition to prognosis, with the exam questions ready',
    content: `
## Definition
What is {name}? >>

## Causes and risk factors
Causes of {name}
    +

## Pathophysiology


## Signs and symptoms
Signs and symptoms of {name}
    +

## Diagnosis
How is {name} diagnosed? >>

## Treatment
First-line treatment of {name} >>

## Complications and prognosis
`,
  },
  {
    id: 'drug', group: 'Medicine', name: 'Drug', icon: 'pill', tint: TEAL, example: 'Metformin',
    about: 'Mechanism, uses, dose, side effects and warnings',
    content: `
## At a glance

| Class | Route | Usual dose | Half-life |
| --- | --- | --- | --- |
|  |  |  |  |

## Mechanism
How does {name} work? >>

## Indications
Indications for {name}
    +

## Side effects
Side effects of {name}
    +

## Contraindications and interactions
When is {name} contraindicated? >>

## Monitoring
`,
  },
  {
    id: 'case', group: 'Medicine', name: 'Clinical case', icon: 'stethoscope', tint: BLUE, example: 'Chest pain at 3 a.m.',
    about: 'One patient, from the first complaint to the lesson learned',
    content: `
> The patient in one sentence:

## Presentation


## Examination

| Temp | HR | BP | RR | SpO₂ |
| --- | --- | --- | --- | --- |
|  |  |  |  |  |

## Investigations


## Differential diagnosis

| Diagnosis | For | Against |
| --- | --- | --- |
|  |  |  |
|  |  |  |

## Management


## What I will do differently next time
`,
  },
  {
    id: 'wanted', group: 'Medicine', name: 'Wanted: microbe', icon: 'bug', tint: AMBER, example: 'Staph. aureus',
    about: 'A bacterium, virus or parasite as a wanted poster',
    content: `
> **WANTED** for crimes against the human body

## Description
What does {name} look like under the microscope? >>

## Known hideouts
Where does {name} live, and how does it spread? >>

## Weapons
Virulence factors of {name}
    +

## Crimes
Diseases caused by {name}
    +

## How to catch it
Which test identifies {name}? >>

## How to stop it
Treatment of {name} >>

## Last seen
`,
  },
  {
    id: 'emergency', group: 'Medicine', name: 'Emergency protocol', icon: 'siren', tint: RED, example: 'Anaphylaxis',
    about: 'Red flags, ABCDE and what to do minute by minute',
    content: `
## Red flags
Red flags of {name}
    +

## ABCDE

| Step | Look for | Do |
| --- | --- | --- |
| Airway |  |  |
| Breathing |  |  |
| Circulation |  |  |
| Disability |  |  |
| Exposure |  |  |

## First 10 minutes
First steps in {name}, in order
    +

## Drugs and doses


## When to call for help


## Mistakes to avoid
`,
  },
  {
    id: 'lookalikes', group: 'Medicine', name: 'Look-alikes', icon: 'scale', tint: VIOLET, example: 'Gout or pseudogout',
    about: 'Two conditions you keep confusing, side by side',
    content: `
## Side by side

|  | A | B |
| --- | --- | --- |
| Typical patient |  |  |
| Onset |  |  |
| Key sign |  |  |
| Best test |  |  |
| Treatment |  |  |

## The one clue that separates them
How do you tell them apart? >>

## What they share


## My trick to remember it
`,
  },
  {
    id: 'anatomy', group: 'Medicine', name: 'Anatomy', icon: 'bone', tint: GRAY, example: 'The brachial plexus',
    about: 'A structure, its neighbours, supply and clinical side',
    content: `
## Where it is
Where is {name}? >>

## Relations

| Front | Behind | Above | Below |
| --- | --- | --- | --- |
|  |  |  |  |

## Supply

| Artery | Vein | Nerve | Lymph |
| --- | --- | --- | --- |
|  |  |  |  |

## What it does
What is the function of {name}? >>

## If it is injured
What happens when {name} is damaged? >>
`,
  },
  {
    id: 'procedure', group: 'Medicine', name: 'Procedure', icon: 'syringe', tint: GREEN, example: 'Lumbar puncture',
    about: 'Before, during and after, step by step',
    content: `
## Why and why not
Indications for {name}
    +
Contraindications to {name}
    +

## Equipment
-

## Steps
Steps of {name}, in order
    +

## Afterwards


## Complications
Complications of {name}
    +

## Tips from people who do it well
`,
  },
  {
    id: 'labtest', group: 'Medicine', name: 'Lab test', icon: 'flask', tint: TEAL, example: 'Troponin',
    about: 'What it measures, normal values, high and low',
    content: `
## What it measures
What does {name} measure? >>

## Normal range


## High or low

| High | Low |
| --- | --- |
|  |  |
|  |  |

## When to order it


## What can fool it
What gives a false {name} result? >>
`,
  },
  {
    id: 'lecture', group: 'Study', name: 'Lecture', icon: 'presentation', tint: BLUE, example: 'Acid–base balance',
    about: 'Key ideas first, then notes, terms and open questions',
    content: `
## Key ideas
1.

## Notes


## Terms to know

| Term | Meaning |
| --- | --- |
|  |  |
|  |  |

## Questions to follow up
-

## Summary in three sentences
`,
  },
  {
    id: 'cornell', group: 'Study', name: 'Cornell notes', icon: 'columns', tint: AMBER, example: 'The cardiac cycle',
    about: 'Cues on the left, notes on the right, summary below',
    content: `
| Cues and questions | Notes |
| --- | --- |
|  |  |
|  |  |
|  |  |
|  |  |

## Summary


## Test yourself
What is the main point of {name}? >>
`,
  },
  {
    id: 'simply', group: 'Study', name: 'Explain it simply', icon: 'bulb', tint: AMBER, example: 'Osmosis',
    about: 'Teach it to a 12-year-old and find your gaps',
    content: `
## In words a 12-year-old would understand


## It is a bit like…
> Think of {name} as

## An example from real life


## Where I got stuck


## Once more, shorter
{name} in one sentence >>
`,
  },
  {
    id: 'palace', group: 'Study', name: 'Memory palace', icon: 'castle', tint: VIOLET, example: 'The cranial nerves',
    about: 'Walk through a place you know and leave a fact in each room',
    content: `
> The place I am walking through:

## The route

| Stop | What I see there | What it stands for |
| --- | --- | --- |
| 1. Front door |  |  |
| 2. Hallway |  |  |
| 3. Kitchen |  |  |
| 4. Stairs |  |  |
| 5. Bedroom |  |  |

## Walk it from memory
The stops of {name}, in order
    +

## The silliest picture of all
`,
  },
  {
    id: 'mistakes', group: 'Study', name: 'Mistake log', icon: 'rotate', tint: RED, example: 'Cardiology quiz',
    about: 'Turn every wrong answer into one you will get right',
    content: `
## What I got wrong

| Question | I said | The answer | Why I missed it |
| --- | --- | --- | --- |
|  |  |  |  |
|  |  |  |  |
|  |  |  |  |

## The pattern behind them


## Rules for next time
-

## Ask me again
What did I get wrong about {name}? >>
`,
  },
  {
    id: 'vocabulary', group: 'Study', name: 'Vocabulary', icon: 'languages', tint: GREEN, example: 'Spanish: food',
    about: 'Words that ask you both ways round, with examples',
    content: `
## New words
First word <>
Second word <>
Third word <>

## In a sentence


## Easily confused

| This | Not this | The difference |
| --- | --- | --- |
|  |  |  |
|  |  |  |

## Word families
-
`,
  },
  {
    id: 'exam', group: 'Study', name: 'Exam countdown', icon: 'target', tint: RED, example: 'Pharmacology final',
    about: 'What will be asked, how sure you are, the last week',
    content: `
> Exam date:

## Topics

| Topic | How sure am I (1–5) | Next step |
| --- | --- | --- |
|  |  |  |
|  |  |  |
|  |  |  |

## Sure to be asked
-

## The last seven days

| Day | Learn | Review |
| --- | --- | --- |
| 7 |  |  |
| 5 |  |  |
| 3 |  |  |
| 1 | Nothing new | Weak spots only |

## The night before
-
`,
  },
  {
    id: 'chapter', group: 'Study', name: 'Book chapter', icon: 'book', tint: GRAY, example: 'Thinking in systems',
    about: 'The argument, the best ideas and what you think of it',
    content: `
## Before reading: what I expect


## The chapter in one sentence
What is {name} about? >>

## Ideas worth keeping
1.

## A line I liked
>

## Do I agree?


## What it connects to
`,
  },
  {
    id: 'article', group: 'Research', name: 'Research article', icon: 'newspaper', tint: BLUE, example: 'The DAPA-HF trial',
    about: 'Question, methods, results and whether to believe them',
    content: `
> Reference:

## The question
What did {name} ask? >>

## PICO

| Patients | Intervention | Comparison | Outcome |
| --- | --- | --- | --- |
|  |  |  |  |

## Results
What did {name} find? >>

## Can I trust it?

| Strengths | Weaknesses |
| --- | --- |
|  |  |

## What it changes in practice
`,
  },
  {
    id: 'review', group: 'Research', name: 'Literature table', icon: 'table', tint: TEAL, example: 'Statins after 75',
    about: 'Several studies compared at a glance',
    content: `
## What I am looking for


## Studies

| Study | Design | Patients | Finding | Quality |
| --- | --- | --- | --- | --- |
|  |  |  |  |  |
|  |  |  |  |  |
|  |  |  |  |  |

## Where they agree


## Where they disagree


## What nobody has studied yet
`,
  },
  {
    id: 'project', group: 'Research', name: 'Research project', icon: 'microscope', tint: VIOLET, example: 'Sleep and memory',
    about: 'From an idea to a protocol you can start',
    content: `
## The idea in one sentence


## What is already known


## Hypothesis
>

## Method

| Who | What | How many | How measured |
| --- | --- | --- | --- |
|  |  |  |  |

## What could go wrong
-

## Next three steps
1.
`,
  },
  {
    id: 'detective', group: 'Thinking', name: 'Detective board', icon: 'search', tint: AMBER, example: 'The missing iron',
    about: 'Clues, suspects and a verdict, for any hard problem',
    content: `
## The mystery
> What does not make sense:

## Clues
-

## Suspects

| Suspect | Fits the clues | Has an alibi |
| --- | --- | --- |
|  |  |  |
|  |  |  |
|  |  |  |

## The clue that cracks it
What settles the case of {name}? >>

## Verdict
`,
  },
  {
    id: 'whys', group: 'Thinking', name: 'Five whys', icon: 'layers', tint: TEAL, example: 'Failed the mock exam',
    about: 'Keep asking why until you reach the root',
    content: `
## What happened


## 1. Why?


## 2. And why is that?


## 3. And why is that?


## 4. And why is that?


## 5. The root


## In short
What is the root cause of {name}? >>
`,
  },
  {
    id: 'debate', group: 'Thinking', name: 'Two sides', icon: 'swords', tint: RED, example: 'Screening for everyone',
    about: 'The best case for, the best case against, your verdict',
    content: `
## The question


## The case

| For | Against |
| --- | --- |
|  |  |
|  |  |
|  |  |

## The strongest argument against my own view


## My verdict, for now
>

## What would change my mind
`,
  },
  {
    id: 'timeline', group: 'Thinking', name: 'Timeline', icon: 'hourglass', tint: GRAY, example: 'The French Revolution',
    about: 'What happened when, and what led to what',
    content: `
## Before it all began


## Timeline

| When | What happened | Why it matters |
| --- | --- | --- |
|  |  |  |
|  |  |  |
|  |  |  |
|  |  |  |

## The turning point
What was the turning point of {name}? >>

## In order, from memory
The stages of {name}
    +
`,
  },
  {
    id: 'formula', group: 'Science & code', name: 'Formula', icon: 'sigma', tint: VIOLET, example: 'Cardiac output',
    about: 'Symbols, units, when it works and a solved example',
    content: `
## The formula
What is the formula for {name}? >>

## Symbols

| Symbol | Meaning | Unit |
| --- | --- | --- |
|  |  |  |
|  |  |  |

## Where it comes from


## When it does not apply
When does {name} not hold? >>

## Worked example
1.
`,
  },
  {
    id: 'code', group: 'Science & code', name: 'Code concept', icon: 'code', tint: GREEN, example: 'Recursion',
    about: 'What it does, the smallest example and the traps',
    content: `
## What it is for
When would you use {name}? >>

## Smallest example
\`\`\`

\`\`\`

## How it works


## Traps
-

## Instead of it

| Option | Better when | Worse when |
| --- | --- | --- |
|  |  |  |
|  |  |  |
`,
  },
].map((t) => ({ ...t, content: t.content.slice(1) }))
