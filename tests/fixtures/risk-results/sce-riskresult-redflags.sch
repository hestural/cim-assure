<?xml version="1.0" encoding="UTF-8"?>
<!--
  =============================================================================
  SCE RiskResult operational red flags — Schematron
  =============================================================================
  Flags transformer WorkNotification records whose location falls in the same
  operational vicinity as a WildfireRiskScore location.

  Rule intent:
  A WorkNotification is red flagged when:
    1. it contains an Asset whose Asset.type is TRANSFORMER, and
    2. it has a Location/PositionPoint with xPosition/yPosition, and
    3. at least one WildfireRiskScore has a Location/PositionPoint within a
       10-mile radius of that work location.

  Distance note:
  Browser Schematron support in CIM Assure is XSLT 1.0, which has arithmetic
  but no trigonometric functions. The rule therefore uses an equirectangular
  miles approximation suitable for the local operating area in the sample
  RiskResult payloads:

    latitude miles  ~= 69.0 * latitude degrees
    longitude miles ~= 57.2 * longitude degrees near 34 degrees latitude

  The squared distance is compared to 10^2 = 100 square miles. If this pack is
  reused outside that latitude band, adjust the longitude multiplier to the
  local miles-per-degree value or replace this with a Schematron engine that
  supports a haversine extension function.
  =============================================================================
-->
<sch:schema xmlns:sch="http://purl.oclc.org/dsdl/schematron" queryBinding="xslt">
  <sch:title>SCE RiskResult transformer wildfire-risk red flags</sch:title>

  <sch:pattern id="sce-riskresult-redflags">
    <sch:title>Transformer work history near wildfire risk scores</sch:title>

    <sch:rule context="WorkNotification">
      <sch:report
        id="SCE-RISK-TX-WORK-10MI"
        role="warning"
        test="
          .//*[local-name()='Asset']/*[local-name()='type'][translate(normalize-space(.), 'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') = 'TRANSFORMER']
          and .//*[local-name()='PositionPoint'][*[local-name()='xPosition'][normalize-space()] and *[local-name()='yPosition'][normalize-space()]]
          and
          //*[local-name()='WildfireRiskScore']
            [.//*[local-name()='PositionPoint']
              [
                (((number(*[local-name()='yPosition']) - number((current()//*[local-name()='PositionPoint'][*[local-name()='xPosition'][normalize-space()] and *[local-name()='yPosition'][normalize-space()]][1]/*[local-name()='yPosition'])[1])) * 69.0)
                 * ((number(*[local-name()='yPosition']) - number((current()//*[local-name()='PositionPoint'][*[local-name()='xPosition'][normalize-space()] and *[local-name()='yPosition'][normalize-space()]][1]/*[local-name()='yPosition'])[1])) * 69.0))
                +
                (((number(*[local-name()='xPosition']) - number((current()//*[local-name()='PositionPoint'][*[local-name()='xPosition'][normalize-space()] and *[local-name()='yPosition'][normalize-space()]][1]/*[local-name()='xPosition'])[1])) * 57.2)
                 * ((number(*[local-name()='xPosition']) - number((current()//*[local-name()='PositionPoint'][*[local-name()='xPosition'][normalize-space()] and *[local-name()='yPosition'][normalize-space()]][1]/*[local-name()='xPosition'])[1])) * 57.2))
                &lt;= 100
              ]
            ]">
        Red flag: transformer work notification <sch:value-of select="(.//*[local-name()='mRID'][normalize-space()] | @mRID | @id)[1]"/> is within 10 miles of a WildfireRiskScore location. Intersect this work history with the nearby risk score for prioritization, feature engineering, optimization, and causal analysis.
      </sch:report>
    </sch:rule>
  </sch:pattern>
</sch:schema>
