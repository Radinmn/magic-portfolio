import { type NextRequest, NextResponse } from "next/server";
import { isAllowedHost } from "@/utils/allowedHosts";

export async function GET(request: NextRequest) {
  try {
    // Get the URL parameter
    const url = new URL(request.url);
    const imageUrl = url.searchParams.get("url");

    if (!imageUrl) {
      return NextResponse.json({ error: "Missing URL parameter" }, { status: 400 });
    }

    if (!isAllowedHost(imageUrl)) {
      return NextResponse.json({ error: "This address is not allowed" }, { status: 403 });
    }

    // Fetch the image
    const response = await fetch(imageUrl, {
      redirect: "error",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; ImageProxy/1.0)",
      },
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: `Failed to fetch image: ${response.status}` },
        { status: response.status },
      );
    }

    // Get the image data
    const contentType = response.headers.get("content-type") || "image/jpeg";

    if (!contentType.startsWith("image/") || contentType.includes("svg")) {
      return NextResponse.json({ error: "Not an image" }, { status: 415 });
    }

    const imageData = await response.arrayBuffer();

    // Return the image with appropriate headers
    return new NextResponse(imageData, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch (error) {
    console.error("Error proxying image:", error);
    return NextResponse.json({ error: "Failed to proxy image" }, { status: 500 });
  }
}
