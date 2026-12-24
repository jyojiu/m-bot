import { SkillCategory } from "../generated/prisma/client.js";

export interface SkillSeed {
  name: string;
  category: SkillCategory;
  description?: string;
}

const skillGroups: Partial<Record<SkillCategory, string[]>> = {

  PROGRAMMING_LANGUAGE: [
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
    "SQL"
  ],

  DATA_STRUCTURES: [
    "Arrays",
    "Strings",
    "Linked Lists",
    "Stacks",
    "Queues",
    "Hash Tables",
    "Trees",
    "Binary Search Trees",
    "Heaps",
    "Graphs",
    "Tries",
    "Disjoint Set Union"
  ],

  ALGORITHMS: [
    "Sorting",
    "Binary Search",
    "Recursion",
    "Backtracking",
    "Dynamic Programming",
    "Greedy Algorithms",
    "Graph Algorithms",
    "Sliding Window",
    "Two Pointers",
    "Bit Manipulation",
    "Divide and Conquer",
    "Prefix Sum"
  ],

  FRONTEND: [
    "HTML",
    "CSS",
    "React",
    "Next.js",
    "Angular",
    "Vue.js",
    "Blazor",
    "Tailwind CSS",
    "Web Accessibility",
    "Frontend Performance"
  ],

  BACKEND: [
    "Node.js",
    "Express.js",
    "NestJS",
    "ASP.NET Core",
    "Spring Boot",
    "Django",
    "FastAPI",
    "REST APIs",
    "GraphQL",
    "WebSockets",
    "gRPC"
  ],

  DATABASE: [
    "PostgreSQL",
    "SQL Server",
    "MySQL",
    "MongoDB",
    "Redis",
    "Database Design",
    "Database Indexing",
    "Query Optimization",
    "Database Transactions"
  ],

  SYSTEM_DESIGN: [
    "Low Level Design",
    "High Level Design",
    "Distributed Systems",
    "Microservices",
    "Load Balancing",
    "Caching",
    "Message Queues",
    "Database Sharding",
    "Database Replication",
    "Rate Limiting",
    "Event Driven Architecture",
    "Scalability",
    "Consistency Models"
  ],

  DEVOPS: [
    "Docker",
    "Kubernetes",
    "CI/CD",
    "GitHub Actions",
    "Linux",
    "Terraform",
    "Monitoring",
    "Observability"
  ],

  CLOUD: [
    "AWS",
    "Microsoft Azure",
    "Google Cloud",
    "Serverless Computing",
    "Cloud Architecture"
  ],

  TESTING: [
    "Unit Testing",
    "Integration Testing",
    "End-to-End Testing",
    "Test Driven Development",
    "Performance Testing"
  ],

  SECURITY: [
    "Authentication",
    "Authorization",
    "OAuth 2.0",
    "JWT",
    "OWASP",
    "Application Security",
    "Cryptography"
  ],

  SOFTWARE_ENGINEERING: [
    "Git",
    "SOLID Principles",
    "Design Patterns",
    "Clean Architecture",
    "Clean Code",
    "Code Review",
    "Refactoring",
    "Debugging",
    "Object Oriented Programming",
    "Functional Programming",
    "Agile Development"
  ],

  OTHER: [
    "Artificial Intelligence",
    "Machine Learning",
    "Large Language Models",
    "Prompt Engineering",
    "Model Context Protocol"
  ]
};

export const SKILLS: SkillSeed[] = Object.entries(
  skillGroups
).flatMap(([category, names]) =>
  names.map(name => ({
    name,
    category: category as SkillCategory
  }))
);