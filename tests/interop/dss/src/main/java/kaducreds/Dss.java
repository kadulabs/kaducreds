package kaducreds;

import eu.europa.esig.dss.enumerations.DigestAlgorithm;
import eu.europa.esig.dss.enumerations.JWSSerializationType;
import eu.europa.esig.dss.enumerations.SignatureLevel;
import eu.europa.esig.dss.enumerations.SignaturePackaging;
import eu.europa.esig.dss.jades.JAdESSignatureParameters;
import eu.europa.esig.dss.jades.signature.JAdESService;
import eu.europa.esig.dss.model.FileDocument;
import eu.europa.esig.dss.model.InMemoryDocument;
import eu.europa.esig.dss.model.x509.CertificateToken;
import eu.europa.esig.dss.service.crl.OnlineCRLSource;
import eu.europa.esig.dss.service.http.commons.CommonsDataLoader;
import eu.europa.esig.dss.service.http.commons.OCSPDataLoader;
import eu.europa.esig.dss.service.ocsp.OnlineOCSPSource;
import eu.europa.esig.dss.service.tsp.OnlineTSPSource;
import eu.europa.esig.dss.spi.DSSUtils;
import eu.europa.esig.dss.spi.validation.CommonCertificateVerifier;
import eu.europa.esig.dss.spi.x509.CommonTrustedCertificateSource;
import eu.europa.esig.dss.spi.x509.aia.DefaultAIASource;
import eu.europa.esig.dss.token.Pkcs12SignatureToken;
import eu.europa.esig.dss.validation.SignedDocumentValidator;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyStore.PasswordProtection;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.jose4j.json.JsonUtil;

/**
 * What the official library does, to compare it with what we do. The answer is a JSON for each line.
 *
 * <pre>
 * validate root.pem file...
 * sign root.pem key.p12 password http://service/timestamps credential.jsonld level...
 * </pre>
 */
public final class Dss {

  public static void main(String[] args) throws Exception {
    var verifier = verifier(args[1]);
    if (args[0].equals("validate")) {
      for (int i = 2; i < args.length; i++) System.out.println(JsonUtil.toJson(validate(verifier, args[i])));
      return;
    }
    var credential = Files.readAllBytes(Path.of(args[5]));
    for (int i = 6; i < args.length; i++) {
      System.out.println(sign(verifier, args[2], args[3], args[4], credential, args[i]));
    }
  }

  private static Map<String, Object> validate(CommonCertificateVerifier verifier, String file) {
    var validator = SignedDocumentValidator.fromDocument(new FileDocument(file));
    validator.setCertificateVerifier(verifier);
    var reports = validator.validateDocument();
    var simple = reports.getSimpleReport();
    var id = simple.getFirstSignatureId();
    List<Boolean> timestamps = new ArrayList<>();
    for (var timestamp : reports.getDiagnosticData().getTimestampList()) {
      timestamps.add(timestamp.isMessageImprintDataIntact() && timestamp.isSignatureIntact());
    }
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("indication", simple.getIndication(id).name());
    result.put("format", simple.getSignatureFormat(id).toString());
    result.put("intact", reports.getDiagnosticData().getSignatureById(id).isSignatureIntact());
    result.put("timestamps", timestamps);
    result.put("problems", simple.getAdESValidationErrors(id).stream().map(message -> message.getValue()).toList());
    return result;
  }

  /** With the same parameters as the official issuer (EDCI, JadesSignService). */
  private static String sign(
      CommonCertificateVerifier verifier, String p12, String password, String timestamps, byte[] credential, String level)
      throws Exception {
    try (var token = new Pkcs12SignatureToken(new File(p12), new PasswordProtection(password.toCharArray()))) {
      var key = token.getKeys().get(0);
      var parameters = new JAdESSignatureParameters();
      parameters.setSignatureLevel(SignatureLevel.valueByName("JAdES-BASELINE-" + level));
      parameters.setSignaturePackaging(SignaturePackaging.ENVELOPING);
      parameters.setJwsSerializationType(JWSSerializationType.JSON_SERIALIZATION);
      parameters.setBase64UrlEncodedPayload(false);
      parameters.setBase64UrlEncodedEtsiUComponents(true);
      parameters.setDigestAlgorithm(DigestAlgorithm.SHA256);
      parameters.setSigningCertificate(key.getCertificate());
      parameters.setCertificateChain(key.getCertificateChain());
      parameters.bLevel().setSigningDate(new Date());

      var service = new JAdESService(verifier);
      service.setTspSource(new OnlineTSPSource(timestamps));
      var document = new InMemoryDocument(credential);
      var signature = token.sign(service.getDataToSign(document, parameters), DigestAlgorithm.SHA256, key);
      var output = new ByteArrayOutputStream();
      service.signDocument(document, parameters, signature).writeTo(output);
      return output.toString(StandardCharsets.UTF_8).replace("\n", "");
    }
  }

  private static CommonCertificateVerifier verifier(String root) throws Exception {
    var http = new CommonsDataLoader();
    var trusted = new CommonTrustedCertificateSource();
    CertificateToken certificate = DSSUtils.loadCertificate(new File(root));
    trusted.addCertificate(certificate);
    var verifier = new CommonCertificateVerifier();
    verifier.setTrustedCertSources(trusted);
    verifier.setAIASource(new DefaultAIASource(http));
    verifier.setOcspSource(new OnlineOCSPSource(new OCSPDataLoader()));
    verifier.setCrlSource(new OnlineCRLSource(http));
    return verifier;
  }
}
