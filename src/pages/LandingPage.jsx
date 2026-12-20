import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Menu, X } from "lucide-react";

import menroLogo from "../assets/menrologo-transparent.png";
import heroImage from "../assets/headerimg.jpg";
import aboutImage from "../assets/aboutsys.jpg";
import "../styles/landing-page.css";

const PROGRAM_ITEMS = [
  {
    id: "seedling-request",
    label: "Seedling Request Management",
    purpose: "Participants submit individual or group requests online. MENRO Staff encode walk-in requests.",
    problem: "Staff review requests, coordinate schedules, and return incomplete requests for correction. The Administrator approves or rejects reviewed requests.",
  },
  {
    id: "sapling-distribution",
    label: "Seedling Distribution",
    purpose: "Staff record the quantities actually handed over for approved requests.",
    problem: "Confirming a release updates inventory and records the distribution. Requesters can check the released quantities in their request details.",
  },
  {
    id: "planting-activity",
    label: "Planting Activity Management",
    purpose: "The event calendar shows scheduled planting activities, including the date, time, and site.",
    problem: "Eligible requesters can share an event invitation. Guests use the link to register attendance once the event starts.",
  },
  {
    id: "planting-site",
    label: "Planting Site Management",
    purpose: "When the request requires a site, requesters can select a registered site or propose a new one.",
    problem: "MENRO uses registered site locations to coordinate planting and check submitted photo locations.",
  },
  {
    id: "planting-reports",
    label: "Tree Planting Reports",
    purpose: "Eligible Participants report the actual planting date and quantities and submit original geo-tagged photos.",
    problem: "The system checks photo location, capture time, and exact duplicates. Staff review the report and evidence before the Administrator makes the final decision.",
  },
  {
    id: "survival-monitoring",
    label: "Survival Monitoring",
    purpose: "MENRO Staff record healthy, damaged, and dead tree counts for eligible plantings.",
    problem: "Another Staff member reviews or returns a standard observation. The Administrator makes the final decision on Staff-reviewed observations.",
  },
  {
    id: "reports-analytics",
    label: "Reports and Analytics",
    purpose: "Authorized Staff and Administrators can view dashboards, charts, and maps and filter records by the available criteria.",
    problem: "Staff and Administrators can generate reports and download them as PDF or editable Word files.",
  },
];

function scrollToSection(sectionId) {
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(sectionId)?.scrollIntoView({
    behavior: reduceMotion ? "auto" : "smooth",
    block: "start",
  });
}

export default function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [programMenuOpen, setProgramMenuOpen] = useState(false);
  const [activeProgram, setActiveProgram] = useState("overview");
  const programMenuRef = useRef(null);

  useEffect(() => {
    const closeOutside = (event) => {
      if (programMenuRef.current && !programMenuRef.current.contains(event.target)) {
        setProgramMenuOpen(false);
      }
    };

    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setProgramMenuOpen(false);
        setMobileMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  const goTo = (sectionId) => {
    setMobileMenuOpen(false);
    setProgramMenuOpen(false);
    scrollToSection(sectionId);
  };

  const openProgram = (programId) => {
    setActiveProgram(programId);
    goTo("reforestation-program");
  };

  return (
    <div className="landing-page">
      <header className="landing-header">
        <nav className="landing-nav" aria-label="Public navigation">
          <button type="button" className="landing-brand" onClick={() => goTo("home")} aria-label="MENRO home">
            <img src={menroLogo} alt="MENRO Bulan logo" />
            <span>
              <strong>Municipal Environment and Natural Resources Office</strong>
              <small>Municipality of Bulan, Sorsogon</small>
            </span>
          </button>

          <button
            type="button"
            className="landing-menu-toggle"
            onClick={() => setMobileMenuOpen((current) => !current)}
            aria-expanded={mobileMenuOpen}
            aria-controls="landing-navigation-links"
            aria-label={mobileMenuOpen ? "Close navigation" : "Open navigation"}
          >
            {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>

          <div id="landing-navigation-links" className={`landing-nav-links${mobileMenuOpen ? " open" : ""}`}>
            <button type="button" onClick={() => goTo("home")}>Home</button>
            <button type="button" onClick={() => goTo("about")}>About</button>

            <div className="landing-program-menu" ref={programMenuRef}>
              <button
                type="button"
                className="landing-program-trigger"
                onClick={() => setProgramMenuOpen((current) => !current)}
                aria-expanded={programMenuOpen}
                aria-haspopup="menu"
              >
                Reforestation Program
                <ChevronDown size={15} aria-hidden="true" />
              </button>

              {programMenuOpen && (
                <div className="landing-program-dropdown" role="menu">
                  <button type="button" role="menuitem" onClick={() => openProgram("overview")}>Overview</button>
                  {PROGRAM_ITEMS.map((item) => (
                    <button type="button" role="menuitem" key={item.id} onClick={() => openProgram(item.id)}>
                      <span>{item.label}</span><span aria-hidden="true">→</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button type="button" onClick={() => goTo("guidelines")}>Guidelines</button>
            <button type="button" onClick={() => goTo("contact")}>Contact</button>
            <Link className="landing-get-started landing-nav-cta" to="/login">Get Started →</Link>
          </div>
        </nav>
      </header>

      <main>
        <section id="home" className="landing-hero" style={{ "--landing-hero-image": `url(${heroImage})` }}>
          <div className="landing-hero-content">
            <p className="landing-eyebrow">GREENER BULAN. BRIGHTER TOMORROW.</p>
            <h1>GEO-TAGGED REFORESTATION MONITORING SYSTEM</h1>
            <h2>Municipality of Bulan, Sorsogon</h2>
            <p className="landing-hero-description">
              Request seedlings and track planting activities in Bulan. MENRO uses the system to coordinate releases,
              review geo-tagged planting reports, and monitor tree survival.
            </p>
            <div className="landing-hero-actions">
              <Link className="landing-get-started" to="/login">Get Started →</Link>
              <button type="button" className="landing-secondary-action" onClick={() => goTo("about")}>Learn More</button>
            </div>
          </div>
        </section>

        <section id="about" className="landing-section landing-about">
          <div className="landing-section-inner landing-about-grid">
            <div className="landing-about-copy">
              <p className="landing-section-kicker">PUBLIC INFORMATION</p>
              <h2>About the System</h2>
              <p>
                The system supports the Municipal Environment and Natural Resources Office (MENRO) of Bulan, Sorsogon,
                in managing local reforestation activities.
              </p>
              <p>
                Participants can track their own requests, planting schedules, and report status. Invited guests can register
                attendance through an event link without creating a MENRO account.
              </p>
              <p>
                MENRO Staff and Administrators use role-based tools to review submissions, manage records, and report on
                reforestation activities.
              </p>
            </div>
            <figure className="landing-about-image">
              <img src={aboutImage} alt="Tree planting activity in Bulan, Sorsogon" />
            </figure>
          </div>
        </section>

        <section id="reforestation-program" className="landing-section landing-program-section">
          <div className="landing-section-inner">
            <div className="landing-section-heading">
              <p className="landing-section-kicker">SUPPORTED ACTIVITIES</p>
              <h2>Reforestation Program</h2>
              <p>
                Explore the system workflows from seedling requests and release to planting, monitoring, and reporting.
              </p>
            </div>

            <div className="landing-program-accordion">
              {PROGRAM_ITEMS.map((item) => {
                const expanded = activeProgram === item.id;
                return (
                  <article className={`landing-program-item${expanded ? " expanded" : ""}`} key={item.id}>
                    <button
                      type="button"
                      onClick={() => setActiveProgram(expanded ? "overview" : item.id)}
                      aria-expanded={expanded}
                      aria-controls={`program-${item.id}`}
                    >
                      <span>{item.label}</span><span aria-hidden="true">→</span>
                    </button>
                    {expanded && (
                      <div id={`program-${item.id}`} className="landing-program-detail">
                        <p><strong>Purpose</strong>{item.purpose}</p>
                        <p><strong>How it works</strong>{item.problem}</p>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section id="guidelines" className="landing-section landing-guidelines">
          <div className="landing-section-inner">
            <div className="landing-section-heading">
              <p className="landing-section-kicker">PUBLIC RESOURCES</p>
              <h2>Guidelines and Resources</h2>
              <p>Check what you need to submit a request or planting report and how event attendance and monitoring work.</p>
            </div>

            <div className="landing-resource-grid">
              <button type="button" className="landing-resource-card" onClick={() => goTo("guidelines-details")}>
                <strong>Guidelines &amp; Requirements →</strong>
                <span>Check which details and documents the system asks for.</span>
              </button>
              <button type="button" className="landing-resource-card" onClick={() => openProgram("overview")}>
                <strong>Reforestation Program →</strong>
                <span>See who submits, reviews, and approves records.</span>
              </button>
            </div>

            <div id="guidelines-details" className="landing-guideline-details">
              <div className="landing-guideline-intro">
                <h3>General System Guidelines</h3>
                <p>
                  These instructions explain how to use the system. Contact the MENRO office for official policy or eligibility questions.
                </p>
              </div>
              <div className="landing-guideline-list">
                <article><h4>Seedling Request Information</h4><p>Enter the requested species, quantities, identification details, and preferred release date. Provide site and planting details as prompted. If you are requesting as a group, prepare the request letter required by the form.</p></article>
                <article><h4>Planting Report Requirements</h4><p>Once your released seedlings have been planted, open the eligible record and report the actual planting date and quantities by species. If Staff return the report, follow the correction instructions before resubmitting.</p></article>
                <article><h4>Geo-Tagged Photo Information</h4><p>Upload original photos with embedded location and capture information, or use Take Photo when available. Check the evidence status after submission and follow any correction instructions.</p></article>
                <article><h4>Guest Attendance</h4><p>Open the invitation from the event requester, check the event details, and complete the attendance form after the event starts.</p></article>
                <article><h4>Survival Monitoring Information</h4><p>MENRO Staff record standard survival observations for eligible plantings. The survival rate counts healthy and damaged living trees among the trees checked.</p></article>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer id="contact" className="landing-footer">
        <div className="landing-footer-inner">
          <div className="landing-footer-brand">
            <img src={menroLogo} alt="MENRO Bulan logo" />
            <div><strong>Municipal Environment and Natural Resources Office</strong><span>Municipality of Bulan, Sorsogon</span></div>
          </div>
          <div className="landing-footer-links">
            <strong>Quick Links</strong>
            <button type="button" onClick={() => goTo("home")}>Home</button>
            <button type="button" onClick={() => goTo("about")}>About</button>
            <button type="button" onClick={() => openProgram("overview")}>Reforestation Program</button>
            <button type="button" onClick={() => goTo("guidelines")}>Guidelines</button>
            <button type="button" onClick={() => goTo("contact")}>Contact</button>
          </div>
          <div className="landing-footer-contact">
            <strong>Contact</strong>
            <span>Municipal Environment and Natural Resources Office</span>
            <span>Municipality of Bulan, Sorsogon</span>
            <span>For assistance with requests, schedules, or records, visit the MENRO office.</span>
          </div>
        </div>
        <div className="landing-footer-bottom">
          <p>© 2026 Municipal Environment and Natural Resources Office (MENRO)<br />Municipality of Bulan, Sorsogon.</p>
          <div><Link to="/privacy-policy">Privacy Policy</Link><Link to="/terms-of-service">Terms of Service</Link></div>
        </div>
      </footer>
    </div>
  );
}
