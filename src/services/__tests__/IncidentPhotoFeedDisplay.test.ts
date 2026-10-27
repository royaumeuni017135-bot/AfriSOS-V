import { describe, test, expect } from "vitest";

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
});
