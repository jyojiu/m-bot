import { ExperienceLevel } from "@m-bot/database";

export const EXPERIENCE_LEVELS = [
  {
    label: "Beginner",
    value: ExperienceLevel.BEGINNER,
    description: "Just starting my programming journey",
    emoji: "🌱"
  },
  {
    label: "Intermediate",
    value: ExperienceLevel.INTERMEDIATE,
    description: "Comfortable with programming fundamentals",
    emoji: "💻"
  },
  {
    label: "Advanced",
    value: ExperienceLevel.ADVANCED,
    description: "Experienced in software development",
    emoji: "🚀"
  },
  {
    label: "Expert",
    value: ExperienceLevel.EXPERT,
    description: "Deep technical knowledge and expertise",
    emoji: "🧠"
  }
];

export const PROGRAMMING_LANGUAGES = [
  "Java",
  "Python",
  "JavaScript",
  "TypeScript",
  "C#",
  "C++",
  "C",
  "Go",
  "Rust",
  "Kotlin",
  "Swift",
  "PHP",
  "Ruby",
  "SQL",
  "Other"
] as const;

export const TECHNICAL_INTERESTS = [
  "DSA",
  "Frontend",
  "Backend",
  "Full Stack",
  "System Design",
  "DevOps",
  "Cloud Computing",
  "AI / ML",
  "Databases",
  "Cybersecurity",
  "Mobile Development",
  "Software Testing",
  "Software Architecture"
] as const;

export const LEARNING_GOALS = [
  "Learn programming",
  "Crack technical interviews",
  "Improve problem-solving",
  "Build real-world projects",
  "Master software engineering",
  "Improve existing skills",
  "Prepare for career growth",
  "Learn new technologies"
] as const;

export const DAILY_COMMITMENTS = [
  15, 30, 45, 60, 90, 120, 180
] as const;

export const ONBOARDING_CUSTOM_ID_PREFIX = "onboarding";