// Timeline for the MENRO Bulan promo. Single source of truth for:
//   stage.html (the frames), render-video.mjs (the MP4), and the voice-over script + subtitles.
// Times are in seconds. focus = the point of the screenshot the camera slowly pushes in on (0–1).
window.PROMO = {
  duration: 77.1,
  fps: 30,
  scenes: [
    {
      kind: "intro", start: 0, end: 7.6,
      vo: "Meet MENRO Bulan: request seedlings, plant trees, and watch our forests grow.",
      note: "Warm, upbeat opening. Slight pause after \"MENRO Bulan\".",
    },
    {
      kind: "section", start: 7.6, end: 10.9, section: "For Participants",
      subtitle: "Residents, schools and community groups", background: "assets/participant-dashboard.jpg",
      vo: "First, for participants.",
      note: "Friendly, inviting.",
    },
    {
      kind: "screen", start: 10.9, end: 17.2, section: "Participants", step: 1,
      image: "assets/participant-dashboard.jpg", focus: [0.38, 0.185], zoom: 1.12,
      title: "Your dashboard", caption: "Requests, reports and trees planted at a glance.",
      vo: "Your dashboard shows your requests, reports, and trees planted at a glance.",
    },
    {
      kind: "screen", start: 17.2, end: 22.6, section: "Participants", step: 2,
      image: "assets/participant-request-seedlings.jpg", focus: [0.1, 0.165], zoom: 1.14,
      title: "Request seedlings", caption: "Four simple steps, from your details to final review.",
      vo: "Tap Request Seedlings and follow four simple steps to send your request.",
    },
    {
      kind: "screen", start: 22.6, end: 28.5, section: "Participants", step: 3,
      image: "assets/participant-my-requests.jpg", focus: [0.84, 0.43], zoom: 1.16,
      title: "Track your requests", caption: "Follow each request from Pending Review to Released.",
      vo: "Track every request in My Requests, from Pending Review to Released.",
    },
    {
      kind: "screen", start: 28.5, end: 33.7, section: "Participants", step: 4,
      image: "assets/participant-event-calendar.jpg", focus: [0.86, 0.62], zoom: 1.14,
      title: "Join planting events", caption: "See upcoming activities on the Event Calendar.",
      vo: "Join upcoming tree-planting activities straight from the Event Calendar.",
    },
    {
      kind: "screen", start: 33.7, end: 39.4, section: "Participants", step: 5,
      image: "assets/participant-my-planting-reports.jpg", focus: [0.88, 0.31], zoom: 1.16,
      title: "Report your planting", caption: "Submit photos and details so MENRO can verify them.",
      vo: "After planting, submit a report with photos so MENRO can verify it.",
    },
    {
      kind: "section", start: 39.4, end: 42.7, section: "For MENRO Staff & Admin",
      subtitle: "The people who run the program", background: "assets/staff-dashboard.jpg",
      vo: "For MENRO staff and admins:",
      note: "Shift to a steadier, professional tone.",
    },
    {
      kind: "screen", start: 42.7, end: 48.3, section: "Staff & Admin", step: 1,
      image: "assets/staff-requests.jpg", focus: [0.2, 0.33], zoom: 1.14,
      title: "Review requests", caption: "Every request, sorted by status and ready for review.",
      vo: "Review incoming seedling requests and move them through each approval step.",
    },
    {
      kind: "screen", start: 48.3, end: 53.1, section: "Staff & Admin", step: 2,
      image: "assets/staff-seedlings.jpg", focus: [0.93, 0.33], zoom: 1.12,
      title: "Manage the inventory", caption: "Stock for every species, plus every release.",
      vo: "Keep the seedling inventory up to date, species by species.",
    },
    {
      kind: "screen", start: 53.1, end: 58.5, section: "Staff & Admin", step: 3,
      image: "assets/admin-planting-reports.jpg", focus: [0.75, 0.45], zoom: 1.14,
      title: "Verify planting reports", caption: "Check, return for correction, or verify.",
      vo: "Check planting reports, return them for correction, or verify them.",
    },
    {
      kind: "screen", start: 58.5, end: 64.3, section: "Staff & Admin", step: 4,
      image: "assets/staff-reforestation-analytics.jpg", focus: [0.5, 0.62], zoom: 1.12,
      title: "Read the analytics", caption: "Distribution, planting and survival in clear charts.",
      vo: "Analytics turn every record into clear charts on planting and survival.",
    },
    {
      kind: "screen", start: 64.3, end: 69, section: "Staff & Admin", step: 5,
      image: "assets/admin-map-visualization.jpg", focus: [0.38, 0.6], zoom: 1.18,
      title: "See it on the map", caption: "Every planting site across Bulan's barangays.",
      vo: "And the map shows every planting site across Bulan.",
    },
    {
      kind: "outro", start: 69, end: 77.1,
      vo: "Sign in, tap \"How to use\" on your dashboard, and let's grow Bulan's forests together.",
      note: "Slow down on \"How to use\". End warmly; let the last second breathe.",
    },
  ],
};
