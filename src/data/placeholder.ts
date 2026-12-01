export const profile = {
  name: 'Kyla', // TODO: add your last name
  title: 'Computer Engineering Student',
  tagline:
    'Building toward AI, computer vision, and embedded systems, and leading student tech communities along the way.',
  university: 'University of Cabuyao (Pamantasan ng Cabuyao)',
  email: 'kyladalisay25@gmail.com', // TODO: your real email
  github: 'https://github.com/KylaDalisay', // TODO
  linkedin: 'https://www.linkedin.com/in/kyla-dalisay-0150b8269/', // TODO
};

export const interests = [
  'AI & Agentic AI',
  'Computer Vision',
  'Embedded Systems',
  'Cloud Computing',
  'Networking',
  'Student Leadership',
];

export const technicalSkills = ['Python', 'C++', 'SolidWorks', 'AutoCAD', 'OpenCV', 'Arduino'];

export interface Project {
  slug: string;
  title: string;
  summary: string;
  category: string;
  tech: string[];
  date: string;
  featured: boolean;
  github?: string;
}

export const projects: Project[] = [
  {
    slug: 'equipment-tracking-strongsort',
    title: 'Equipment Tracking and Inventory Management',
    summary:
      'Thesis project that uses a StrongSORT-based tracking pipeline to monitor laboratory equipment and support inventory management, running on an NVIDIA Jetson Nano.',
    category: 'Artificial Intelligence',
    tech: ['Python', 'YOLOv8n', 'StrongSORT', 'PyTorch', 'Jetson Nano'],
    date: '2026 – 2027',
    featured: true,
  },
  {
    slug: 'weather-humidity-monitoring',
    title: 'Weather Monitoring and Humidity Control',
    summary:
      'An Arduino Uno system that reads temperature and humidity, controls a humidifier through a relay, and streams data to a PC dashboard.',
    category: 'Automation',
    tech: ['Arduino Uno', 'React', 'FastAPI', 'SQLite'],
    date: '2026',
    featured: true,
  },
  {
    slug: 'opencv-color-detection-arduino',
    title: 'Color Detection Controlling Arduino',
    summary:
      'A webcam detects blue, green, and red objects with OpenCV and sends serial commands to an Arduino that lights matching LEDs and a buzzer.',
    category: 'Engineering',
    tech: ['Python', 'OpenCV', 'PySerial', 'Arduino Uno'],
    date: '2026',
    featured: true,
  },
  {
    slug: 'arduino-pos-system',
    title: 'Arduino Point-of-Sale System',
    summary:
      'A barcode-scanner-based POS for a course project, with a running total display, a receipt printer, and a cash drawer lock that opens only after checkout.',
    category: 'Engineering',
    tech: ['Arduino', 'Barcode scanner'],
    date: '2026',
    featured: false,
  },
];

export interface ExperienceEntry {
  type: string;
  position: string;
  organization: string;
  period: string;
  description: string;
  skills: string[];
}

export const experience: ExperienceEntry[] = [
  {
    type: 'Leadership',
    position: 'Technical Team Head and Event Head',
    organization: 'Junior Mechatronics and Robotics Society of the Philippines – PnC Student Chapter',
    period: 'Present', // TODO: add your start year, e.g. '2025 – Present'
    description:
      'Lead the chapter’s Technical Team and its competitive divisions, and organize the team and committees that handle technical needs during events. Led the chapter’s first event, a student webinar on AI and networking in industry, and am leading the second, a showcase of robotics and computer vision projects.',
    skills: ['Leadership', 'Event management', 'Team coordination'],
  },
  {
    type: 'Leadership',
    position: 'College of Engineering Representative',
    organization: 'Junior Mechatronics and Robotics Society of the Philippines – PnC Student Chapter',
    period: 'Present', // TODO: add your start year
    description:
      'Represent the College of Engineering and have helped build the chapter since its founding stages, with a focus on governance and partnerships with other colleges.',
    skills: ['Governance', 'Partnerships', 'Collaboration'],
  },
];

export interface Certificate {
  title: string;
  issuer: string;
  date: string;
  skills: string[];
  url?: string;
}

// TODO: replace these samples with your real certificates (or tell me and I'll fill them in)
export const certificates: Certificate[] = [
  {
    title: 'Sample Certificate One',
    issuer: 'Issuing Organization',
    date: 'Jan 2026',
    skills: ['Skill'],
  },
  {
    title: 'Sample Certificate Two',
    issuer: 'Issuing Organization',
    date: 'Aug 2025',
    skills: ['Skill'],
  },
  {
    title: 'Sample Certificate Three',
    issuer: 'Issuing Organization',
    date: 'Mar 2026',
    skills: ['Skill'],
  },
];