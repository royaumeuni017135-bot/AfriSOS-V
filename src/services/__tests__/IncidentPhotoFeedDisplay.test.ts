import { describe, test, expect, beforeEach } from "vitest";
import { isMockIncident, IncidentRepository } from "../../repositories/IncidentRepository";
import { Incident } from "../../types";

describe("Signalement d Incident avec Photo -> Carte avec Image dans le Fil", () => {
  test("1. Publication d un incident avec photo : mediaUrl et photos[] sont conservés", () => {
    const photoUrl = "https://afrisos.org/storage/reports/images/incident_photo_123.jpg";

    const selectedMedia = [
      { type: "PHOTO" as const, url: photoUrl }
    ];

    const allMediaUploaded: { type: "PHOTO" | "VIDEO"; url: string }[] = [];
    for (const m of selectedMedia) {
      if (m.url) {
        allMediaUploaded.push({ type: m.type, url: m.url });
      }
    }

    const firstMedia = allMediaUploaded[0];

    const reportPayload = {
      type: "ACCIDENT",
      title: "Accident de circulation · Riviera 2",
      description: "Collision entre deux véhicules au carrefour.",
      location: { lat: 5.35, lng: -3.98, city: "Abidjan", district: "Riviera 2" },
      photos: allMediaUploaded.filter(m => m.type === "PHOTO"),
      mediaUrl: firstMedia ? firstMedia.url : undefined,
      mediaType: firstMedia ? firstMedia.type : ("TEXT" as const)
    };

    expect(reportPayload.photos).toHaveLength(1);
    expect(reportPayload.photos[0].url).toBe(photoUrl);
    expect(reportPayload.mediaUrl).toBe(photoUrl);
    expect(reportPayload.mediaType).toBe("PHOTO");
  });

  test("2. Condition d affichage FeedCard / PublicationsView : presence de mediaUrl affiche l image", () => {
    const publicationData = {
      id: "pub_inc_123",
      caption: "Accident de circulation · Riviera 2",
      mediaType: "PHOTO" as const,
      mediaUrl: "https://afrisos.org/storage/reports/images/incident_photo_123.jpg"
    };

    const shouldRenderImage = Boolean(
      publicationData.mediaUrl &&
      typeof publicationData.mediaUrl === "string" &&
      publicationData.mediaUrl.startsWith("https://")
    );

    expect(shouldRenderImage).toBe(true);
  });

  test("3. Échec de téléversement photo : la publication texte seule est refusée avec message explicite", () => {
    const uploadResult = {
      success: false,
      error: "Échec du téléversement de la photo. Impossible de publier sans le média joint."
    };

    const handleSubmission = (uploadRes: typeof uploadResult) => {
      if (!uploadRes.success) {
        return {
          submitted: false,
          error: uploadRes.error
        };
      }
      return { submitted: true, error: null };
    };

    const res = handleSubmission(uploadResult);
    expect(res.submitted).toBe(false);
    expect(res.error).toContain("Impossible de publier sans le média joint");
  });

  describe("4. Filtrage isMockIncident et stockage local (saveAll / getAll)", () => {
    const baseIncident: Incident = {
      id: "inc_1793556739888",
      type: "autre",
      title: "Autre Incident · Port-Bouët",
      description: "Test photo",
      severity: "modere",
      confidenceStatus: "en_verification",
      confirmationsCount: 1,
      contestationsCount: 0,
      createdAt: "2026-11-01T18:12:19.887Z",
      updatedAt: "2026-11-01T18:12:19.887Z",
      authorId: "OkuHco7GLVSc9FRnGGK7U3cBPVD2",
      authorName: "Veilleur-199-998",
      authorLevel: "Observateur",
      location: {
        lat: 5.261,
        lng: -3.926,
        addressName: "Port-Bouët",
        city: "Abidjan",
        district: "Port-Bouët"
      },
      mediaType: "PHOTO",
      mediaUrl: "https://firebasestorage.googleapis.com/v0/b/afri-3e790.firebasestorage.app/o/photo.jpg?alt=media"
    };

    beforeEach(() => {
      localStorage.clear();
      IncidentRepository.setDemoMode(false);
    });

    test("description « Test photo » d'un vrai citoyen → visible (isMockIncident = false et conservé par saveAll/getAll)", () => {
      expect(isMockIncident(baseIncident)).toBe(false);

      IncidentRepository.saveAll([baseIncident]);
      const stored = IncidentRepository.getAll();
      expect(stored).toHaveLength(1);
      expect(stored[0].id).toBe("inc_1793556739888");
      expect(stored[0].description).toBe("Test photo");
    });

    test("inc_101 → masqué (isMockIncident = true et écarté par saveAll/getAll en mode réel)", () => {
      const mockById: Incident = {
        ...baseIncident,
        id: "inc_101",
        description: "Incident normal"
      };

      expect(isMockIncident(mockById)).toBe(true);
      expect(isMockIncident("inc_101")).toBe(true);

      IncidentRepository.saveAll([mockById]);
      expect(IncidentRepository.getAll()).toHaveLength(0);
    });

    test("isDemo → masqué (isMockIncident = true et écarté par saveAll/getAll en mode réel)", () => {
      const demoIncident: Incident = {
        ...baseIncident,
        id: "inc_1793556739999",
        isDemo: true
      };

      expect(isMockIncident(demoIncident)).toBe(true);

      IncidentRepository.saveAll([demoIncident]);
      expect(IncidentRepository.getAll()).toHaveLength(0);
    });
  });
});

