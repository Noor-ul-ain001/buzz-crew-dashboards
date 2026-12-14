import type { Person } from "./avatar";

/* Placeholder people for the static design. Replace with ERP data later. */
export const people = {
  sara: { name: "Sara Malik", role: "Chief Operating Officer", skin: "#f1c9a8", hair: "long", hairColor: "#3b2a22", shirt: "#6b3f98" },
  ayesha: { name: "Ayesha Khan", role: "Product Designer", skin: "#e9b48f", hair: "bun", hairColor: "#2a1f1c", shirt: "#3f97ab" },
  michael: { name: "Michael Kopfler", role: "Project Manager", skin: "#f6d3b8", hair: "short", hairColor: "#7a4a2c", shirt: "#4b2f86" },
  alice: { name: "Alice Koller", role: "Marketing Lead", skin: "#f6d3b8", hair: "long", hairColor: "#9a5b3a", shirt: "#eea25c" },
  peter: { name: "Peter Dinklage", role: "Finance Manager", skin: "#e9b48f", hair: "curly", hairColor: "#1f1a24", shirt: "#254079" },
  julia: { name: "Julia Berger", role: "HR Partner", skin: "#f6d3b8", hair: "long", hairColor: "#d9b26a", shirt: "#3f97ab" },
  john: { name: "John Wick", role: "Web Developer", skin: "#f1c9a8", hair: "cap", hairColor: "#eea25c", shirt: "#e5bd2e" },
  omar: { name: "Omar Farooq", role: "Engineering Lead", skin: "#c98f69", hair: "short", hairColor: "#1f1a24", shirt: "#3f97ab" },
  hina: { name: "Hina Raza", role: "Frontend Engineer", skin: "#e9b48f", hair: "bun", hairColor: "#3b2a22", shirt: "#8c62b3" },
  ali: { name: "Ali Hassan", role: "Backend Engineer", skin: "#c98f69", hair: "curly", hairColor: "#2a1f1c", shirt: "#e5bd2e" },
  bilal: { name: "Bilal Ahmed", role: "Ops Coordinator", skin: "#8d5a3f", hair: "short", hairColor: "#1f1a24", shirt: "#eea25c" },
  zara: { name: "Zara Sheikh", role: "Sales Lead", skin: "#f1c9a8", hair: "long", hairColor: "#5a2f2a", shirt: "#e5bd2e" },
  george: { name: "George Limbof", role: "QA Engineer", skin: "#f6d3b8", hair: "bald", hairColor: "#000000", shirt: "#6b3f98" },
  dave: { name: "Dave Jones", role: "Support Agent", skin: "#8d5a3f", hair: "cap", hairColor: "#4b2f86", shirt: "#3f97ab" },
} satisfies Record<string, Person>;
